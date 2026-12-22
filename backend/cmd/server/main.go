package main

import (
	"bufio"
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"defineai-backend/internal/httpapi"
	"defineai-backend/internal/mailer"
	"defineai-backend/internal/notifications"
	"defineai-backend/internal/profile"
	"defineai-backend/internal/store"
	"defineai-backend/internal/workbench"
)

func main() {
	loadDotEnv(".env", "../.env", "../../.env", "backend/.env")

	addr := strings.TrimSpace(os.Getenv("ADDR"))
	if addr == "" {
		port := strings.TrimSpace(os.Getenv("PORT"))
		if port == "" {
			port = "8080"
		}
		addr = "127.0.0.1:" + port
	}

	dataFile := strings.TrimSpace(os.Getenv("DATA_FILE"))
	if dataFile == "" {
		dataFile = "data/store.json"
	}

	authSecret := os.Getenv("AUTH_SECRET")
	strictAuth := !strings.EqualFold(strings.TrimSpace(os.Getenv("STRICT_AUTH")), "false")
	corsOrigin := strings.TrimSpace(os.Getenv("CORS_ORIGIN"))

	dynamoCfg := store.LoadDynamoConfig()
	st, err := store.NewWithDynamo(dataFile, authSecret, dynamoCfg)
	if err != nil {
		log.Fatalf("failed to initialize store (%s): %v", dataFile, err)
	}

	st.InterviewAIURL = strings.TrimRight(strings.TrimSpace(os.Getenv("INTERVIEW_AI_URL")), "/")
 if st.InterviewAIURL == "" { st.InterviewAIURL = "http://127.0.0.1:8001" }

 profileDir := strings.TrimSpace(os.Getenv("PROFILE_STORAGE_DIR"))
	if profileDir == "" {
		profileDir = filepath.Join(filepath.Dir(dataFile), "profile-storage")
	}
	repo := st.ProfileRepository()
	if repo == nil {
		repo, err = profile.NewDiskRepository(filepath.Join(profileDir, "metadata"))
		if err != nil {
			log.Fatalf("failed to initialize profile metadata: %v", err)
		}
	}
	// Never fall back to disk for file bytes. Local development without AWS
	// can start the server, but profile upload and download fail explicitly.
	var blobs profile.BlobStore = profile.UnavailableBlobs{}
	bucket := strings.TrimSpace(os.Getenv("AWS_S3_BUCKET"))
	if bucket != "" {
		if st.ProfileRepository() == nil {
			log.Fatal("AWS_S3_BUCKET requires enabled DynamoDB profile metadata")
		}
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		awsCfg, awsErr := store.LoadAWSConfig(ctx, dynamoCfg)
		cancel()
		if awsErr != nil {
			log.Fatalf("failed to load S3 configuration: %v", awsErr)
		}
		blobs, err = profile.NewS3Blobs(bucket, awsCfg)
		if err != nil {
			log.Fatalf("failed to configure private S3 storage: %v", err)
		}
	} else {
		log.Print("AWS_S3_BUCKET is unset; profile file uploads and downloads are disabled")
	}
	profiles := profile.NewService(repo, blobs)

	resetMailer, err := mailer.FromEnvironment()
	if err != nil {
		log.Printf("password reset email disabled: %v", err)
	}
	verificationMailer, _ := resetMailer.(mailer.VerificationSender)
	invitationMailer, _ := resetMailer.(mailer.InterviewInvitationSender)
	applicationMailer, _ := resetMailer.(mailer.ApplicationNoticeSender)
	googleOAuth := httpapi.LoadGoogleOAuthConfig()
	githubOAuth := httpapi.LoadGitHubOAuthConfig()

	oauthStateSecret := strings.TrimSpace(authSecret)
	if oauthStateSecret == "" {
		oauthStateSecret = st.AuthSecret()
	}

	srv := httpapi.NewServer(st, httpapi.Config{
		StrictAuth:         strictAuth,
		Profiles:           profiles,
		ResetMailer:        resetMailer,
		VerificationMailer: verificationMailer, InvitationMailer: invitationMailer, ApplicationMailer: applicationMailer, RequireVerification: true,
		CORSOrigin:       corsOrigin,
		GoogleOAuth:      googleOAuth,
		GitHubOAuth:      githubOAuth,
		OAuthStateSecret: oauthStateSecret,
		Workbench:        workbench.FromEnvironment(),
	})

	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		// ATS extraction/scoring invokes multiple remote model calls. This must
		// exceed the workbench client's configurable ATS deadline.
		WriteTimeout: 310 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		log.Printf("Define.ai Go backend listening on http://%s (dataFile=%s, dynamoDB=%v, table=%s, strictAuth=%v, googleOAuth=%v, githubOAuth=%v)", addr, dataFile, st.DynamoEnabled(), dynamoCfg.TableName, strictAuth, googleOAuth.Enabled(), githubOAuth.Enabled())
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("http server error: %v", err)
		}
	}()

	cleanupStop := make(chan struct{})
	go func() {
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ticker.C:
				if err := st.PurgeExpiredPending(); err != nil {
					log.Printf("expired account cleanup failed: %v", err)
				}
			case <-cleanupStop:
				return
			}
		}
	}()
	reminderCtx, stopReminders := context.WithCancel(context.Background())
	go srv.RunScreenings(reminderCtx)
	if sender, ok := resetMailer.(mailer.InterviewReminderSender); ok {
		go notifications.RunReminders(reminderCtx, st, sender, log.Printf)
	}
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop
	stopReminders()
	close(cleanupStop)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(ctx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
	log.Println("Define.ai Go backend stopped cleanly.")
}

func loadDotEnv(paths ...string) {
	for _, p := range paths {
		f, err := os.Open(p)
		if err != nil {
			continue
		}
		scanner := bufio.NewScanner(f)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			line = strings.TrimPrefix(line, "export ")
			idx := strings.IndexByte(line, '=')
			if idx <= 0 {
				continue
			}
			key := strings.TrimSpace(line[:idx])
			val := strings.TrimSpace(line[idx+1:])
			if len(val) >= 2 && ((val[0] == '"' && val[len(val)-1] == '"') || (val[0] == '\'' && val[len(val)-1] == '\'')) {
				val = val[1 : len(val)-1]
			}
			if key != "" && os.Getenv(key) == "" {
				_ = os.Setenv(key, val)
			}
		}
		_ = f.Close()
	}
}
