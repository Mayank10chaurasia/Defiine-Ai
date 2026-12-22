package store

import "errors"

var ErrInterviewNotInvited=errors.New("interview invitation is required")
var ErrInterviewNotReady=errors.New("interview questions are not complete")
