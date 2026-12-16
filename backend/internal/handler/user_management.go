package handler

import (
	"crypto/rand"
	"encoding/base64"
	"errors"
	"net/http"
	"net/url"

	"github.com/yyek0/domobeton-website/internal/database"
	"github.com/yyek0/domobeton-website/internal/models"
	"golang.org/x/crypto/bcrypt"
)

func validUserRole(role string) bool {
	switch role {
	case "admin", "manager", "accountant", "referral":
		return true
	default:
		return false
	}
}

func randomURLString(byteCount int) string {
	bytes := make([]byte, byteCount)
	rand.Read(bytes)
	return base64.RawURLEncoding.EncodeToString(bytes)
}

func (h *Handlers) HandleListUsers(w http.ResponseWriter, r *http.Request) {
	users, err := h.Database.ListUsers(r.Context())
	if err != nil {
		h.respondWithError(w, "Не удалось получить список пользователей", http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, users)
}

func (h *Handlers) HandlePatchUser(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "id")
	if err != nil {
		h.respondWithError(w, "Неверный ID пользователя", http.StatusBadRequest, err)
		return
	}
	var patch models.UserPatch
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	if err := decodeJSONBody(r, &patch); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	if (patch.Role == nil && patch.IsActive == nil) || (patch.Role != nil && !validUserRole(*patch.Role)) {
		h.respondWithError(w, "Укажите допустимую роль или состояние учётной записи", http.StatusBadRequest, errors.New("invalid user patch"))
		return
	}
	user, err := h.Database.PatchUser(r.Context(), authenticatedIdentity(r).ID, id, patch)
	switch {
	case errors.Is(err, database.ErrSelfBlock):
		h.respondWithError(w, "Нельзя заблокировать свою учётную запись", http.StatusConflict, err)
	case errors.Is(err, database.ErrLastAdmin):
		h.respondWithError(w, "Должен остаться хотя бы один активный администратор", http.StatusConflict, err)
	case errors.Is(err, database.ErrAdminRequired):
		h.respondWithError(w, "Недостаточно прав", http.StatusForbidden, err)
	case errors.Is(err, database.ErrUserNotFound):
		h.respondWithError(w, "Пользователь не найден", http.StatusNotFound, err)
	case err != nil:
		h.respondWithError(w, "Не удалось изменить пользователя", http.StatusInternalServerError, err)
	default:
		writeJSON(w, http.StatusOK, user)
	}
}

func (h *Handlers) HandleResetUserPassword(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "id")
	if err != nil {
		h.respondWithError(w, "Неверный ID пользователя", http.StatusBadRequest, err)
		return
	}
	password := randomURLString(8)[:10]
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		h.respondWithError(w, "Не удалось сбросить пароль", http.StatusInternalServerError, err)
		return
	}
	err = h.Database.SetUserPassword(r.Context(), id, string(hash))
	switch {
	case errors.Is(err, database.ErrUserNotFound):
		h.respondWithError(w, "Пользователь не найден", http.StatusNotFound, err)
	case err != nil:
		h.respondWithError(w, "Не удалось сбросить пароль", http.StatusInternalServerError, err)
	default:
		writeJSON(w, http.StatusOK, map[string]string{"password": password})
	}
}

type inviteResponse struct {
	models.Invite
	Link string `json:"link"`
}

func inviteWithLink(invite models.Invite) inviteResponse {
	return inviteResponse{Invite: invite, Link: "https://domobeton.ru/login?code=" + url.QueryEscape(invite.Code)}
}

func (h *Handlers) HandleCreateInvite(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Role string `json:"role"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	if !validUserRole(input.Role) {
		h.respondWithError(w, "Выберите роль для приглашения", http.StatusBadRequest, errors.New("invalid invite role"))
		return
	}
	invite, err := h.Database.CreateInvite(r.Context(), randomURLString(18), input.Role, authenticatedIdentity(r).ID)
	if err != nil {
		h.respondWithError(w, "Не удалось создать приглашение", http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusCreated, inviteWithLink(invite))
}

func (h *Handlers) HandleListInvites(w http.ResponseWriter, r *http.Request) {
	invites, err := h.Database.ListInvites(r.Context())
	if err != nil {
		h.respondWithError(w, "Не удалось получить приглашения", http.StatusInternalServerError, err)
		return
	}
	response := make([]inviteResponse, 0, len(invites))
	for _, invite := range invites {
		response = append(response, inviteWithLink(invite))
	}
	writeJSON(w, http.StatusOK, response)
}

func (h *Handlers) HandleRevokeInvite(w http.ResponseWriter, r *http.Request) {
	id, err := positiveQueryID(r, "id")
	if err != nil {
		h.respondWithError(w, "Неверный ID приглашения", http.StatusBadRequest, err)
		return
	}
	err = h.Database.RevokeInvite(r.Context(), id)
	switch {
	case errors.Is(err, database.ErrInviteUnavailable):
		h.respondWithError(w, "Активное приглашение не найдено", http.StatusNotFound, err)
	case err != nil:
		h.respondWithError(w, "Не удалось отозвать приглашение", http.StatusInternalServerError, err)
	default:
		writeJSON(w, http.StatusOK, map[string]string{"status": "success"})
	}
}
