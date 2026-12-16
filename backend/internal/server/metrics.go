package server

import (
	"fmt"
	"net/http"
	"sync"
	"time"
)

type response struct {
	http.ResponseWriter
	code int
}

func (w *response) WriteHeader(code int) {
	if w.code == 0 {
		w.code = code
		w.ResponseWriter.WriteHeader(code)
	}
}

func (w *response) Write(b []byte) (int, error) {
	if w.code == 0 {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(b)
}

var limits = [...]float64{.0005, .001, .0025, .005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5}

type measurements struct {
	sync.Mutex
	codes   map[int]uint64
	buckets [len(limits)]uint64
	count   uint64
	sum     float64
}

func (m *measurements) observe(code int, seconds float64) {
	m.Lock()
	defer m.Unlock()
	m.codes[code]++
	m.count++
	m.sum += seconds
	for i, limit := range limits {
		if seconds <= limit {
			m.buckets[i]++
		}
	}
}

func (m *measurements) serve(w http.ResponseWriter) {
	m.Lock()
	codes := make(map[int]uint64, len(m.codes))
	for code, n := range m.codes {
		codes[code] = n
	}
	buckets, count, sum := m.buckets, m.count, m.sum
	m.Unlock()
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	fmt.Fprintln(w, "# TYPE leads_http_requests_total counter")
	for code, n := range codes {
		fmt.Fprintf(w, "leads_http_requests_total{code=\"%d\"} %d\n", code, n)
	}
	fmt.Fprintln(w, "# TYPE leads_http_duration_seconds histogram")
	for i, v := range limits {
		fmt.Fprintf(w, "leads_http_duration_seconds_bucket{le=\"%g\"} %d\n", v, buckets[i])
	}
	fmt.Fprintf(w, "leads_http_duration_seconds_bucket{le=\"+Inf\"} %d\nleads_http_duration_seconds_count %d\nleads_http_duration_seconds_sum %g\n", count, count, sum)
}

func instrument(next http.Handler) http.Handler {
	m := &measurements{codes: map[int]uint64{200: 0, 201: 0, 400: 0, 500: 0}}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/metrics" && r.Method == http.MethodGet {
			m.serve(w)
			return
		}
		start := time.Now()
		out := &response{ResponseWriter: w}
		next.ServeHTTP(out, r)
		if out.code == 0 {
			out.code = http.StatusOK
		}
		m.observe(out.code, time.Since(start).Seconds())
	})
}
