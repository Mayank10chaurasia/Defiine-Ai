package main

import (
	"bufio"
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"defineai-backend/internal/httpapi"
	"defineai-backend/internal/store"
)

func main() {
	loadDotEnv(".env", "../.env")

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
	strictAuth := strings.EqualFold(strings.TrimSpace(os.Getenv("STRICT_AUTH")), "true")
	corsOrigin := strings.TrimSpace(os.Getenv("CORS_ORIGIN"))

	dynamoCfg := store.LoadDynamoConfig()
	st, err := store.NewWithDynamo(dataFile, authSecret, dynamoCfg)
	if err != nil {
		log.Fatalf("failed to initialize store (%s): %v", dataFile, err)
	}

	googleOAuth := httpapi.LoadGoogleOAuthConfig()
	githubOAuth := httpapi.LoadGitHubOAuthConfig()
	s3Cfg := store.LoadS3Config()
	var s3Backend *store.S3Backend
	if s3Cfg.Enabled() {
		s3Ctx, s3Cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer s3Cancel()
		var s3Err error
		s3Backend, s3Err = store.NewS3Backend(s3Ctx, s3Cfg)
		if s3Err != nil {
			log.Fatalf("failed to initialize S3 (%s): %v", s3Cfg.Bucket, s3Err)
		}
	}

	srv := httpapi.NewServer(st, httpapi.Config{
		StrictAuth:       strictAuth,
		CORSOrigin:       corsOrigin,
		GoogleOAuth:      googleOAuth,
		GitHubOAuth:      githubOAuth,
		OAuthStateSecret: authSecret,
		S3:               s3Backend,
	})

	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Printf("Define.ai Go backend listening on http://%s (dataFile=%s, dynamoDB=%v, table=%s, s3=%v, bucket=%s, strictAuth=%v, googleOAuth=%v, githubOAuth=%v)", addr, dataFile, st.DynamoEnabled(), dynamoCfg.TableName, s3Backend != nil, s3Backend.Bucket(), strictAuth, googleOAuth.Enabled(), githubOAuth.Enabled())
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("http server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop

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
