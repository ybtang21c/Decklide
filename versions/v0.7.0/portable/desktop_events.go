package main

import (
	"fmt"
	"net/http"
	"sync"
	"time"
)

type desktopLifecycle struct {
	mu     sync.Mutex
	active int
	seen   bool
	timer  *time.Timer
	grace  time.Duration
	onIdle func()
}

func newDesktopLifecycle(grace time.Duration, onIdle func()) *desktopLifecycle {
	if grace <= 0 {
		grace = desktopIdleGrace
	}
	return &desktopLifecycle{grace: grace, onIdle: onIdle}
}

func (lifecycle *desktopLifecycle) connect() func() {
	lifecycle.mu.Lock()
	lifecycle.seen = true
	lifecycle.active++
	if lifecycle.timer != nil {
		lifecycle.timer.Stop()
		lifecycle.timer = nil
	}
	lifecycle.mu.Unlock()
	return lifecycle.disconnect
}

func (lifecycle *desktopLifecycle) disconnect() {
	lifecycle.mu.Lock()
	lifecycle.active--
	if lifecycle.active > 0 || !lifecycle.seen || lifecycle.onIdle == nil {
		lifecycle.mu.Unlock()
		return
	}
	if lifecycle.timer == nil {
		lifecycle.timer = time.AfterFunc(lifecycle.grace, func() {
			lifecycle.mu.Lock()
			idle := lifecycle.active == 0
			lifecycle.timer = nil
			lifecycle.mu.Unlock()
			if idle && lifecycle.onIdle != nil {
				lifecycle.onIdle()
			}
		})
	}
	lifecycle.mu.Unlock()
}

// ServeHTTP keeps a Server-Sent Events connection open while the desktop
// browser window is alive. When the last window closes, its EventSource
// disconnects and the listener invokes the idle callback after a short grace
// period, allowing page reloads to reconnect without stopping the server.
func (lifecycle *desktopLifecycle) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", "GET")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	_, _ = fmt.Fprint(w, ": connected\n\n")
	flusher.Flush()

	disconnect := lifecycle.connect()
	defer disconnect()
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-ticker.C:
			if _, err := fmt.Fprint(w, ": keepalive\n\n"); err != nil {
				return
			}
			flusher.Flush()
		}
	}
}
