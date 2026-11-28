package handler

import (
	"errors"
	"net/http"
	"strconv"
	"time"
)

func (h *Handlers) HandleAnalytics(w http.ResponseWriter, r *http.Request) {
	days := 30
	if values := r.URL.Query(); values.Has("days") {
		var err error
		days, err = strconv.Atoi(values.Get("days"))
		if err != nil || (days != 7 && days != 30 && days != 90) {
			h.respondWithError(w, "Выберите период 7, 30 или 90 дней", http.StatusBadRequest, errors.New("invalid analytics period"))
			return
		}
	}
	firstDay := time.Now().In(dashboardTimeZone).AddDate(0, 0, 1-days)
	report, err := h.Database.GetAnalytics(r.Context(), firstDay, days)
	if err != nil {
		h.respondWithError(w, "Не удалось получить аналитику", http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, report)
}
