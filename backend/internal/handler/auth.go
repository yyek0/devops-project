package handler

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"github.com/yyek0/devops-project/backend/internal/database"
	"github.com/yyek0/devops-project/backend/internal/models"
	"golang.org/x/crypto/bcrypt"
)

type authClaims struct {
	UserID int    `json:"user_id"`
	Role   string `json:"role"`
	Name   string `json:"name"`
	jwt.RegisteredClaims
}

type authIdentityKey struct{}

type authIdentity struct {
	models.User
	dashboardTheme string
}

func authenticatedIdentity(r *http.Request) authIdentity {
	identity, _ := r.Context().Value(authIdentityKey{}).(authIdentity)
	return identity
}

func (identity authIdentity) leadActor() models.LeadActor {
	if identity.ID == 0 {
		return models.LeadActor{Name: identity.Name}
	}
	name := strings.TrimSpace(identity.Name)
	if name == "" {
		name = fmt.Sprintf("Пользователь #%d", identity.ID)
	}
	return models.LeadActor{UserID: &identity.ID, Name: name}
}

func registrationPhone(value string) string {
	digits := phoneDigits(value)
	explicitPrefix := strings.HasPrefix(strings.TrimSpace(value), "+")
	switch {
	case len(digits) == 10 && !explicitPrefix:
		return "+7" + digits
	case len(digits) == 11 && (digits[0] == '7' || (digits[0] == '8' && !explicitPrefix)):
		return "+7" + digits[1:]
	default:
		return ""
	}
}

func (h *Handlers) HandleRegister(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Name       string `json:"name"`
		Phone      string `json:"phone"`
		Password   string `json:"password"`
		InviteCode string `json:"invite_code"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	name := strings.TrimSpace(input.Name)
	phone := registrationPhone(input.Phone)
	code := strings.TrimSpace(input.InviteCode)
	if name == "" || phone == "" || input.Password == "" || code == "" ||
		utf8.RuneCountInString(name) > 255 || utf8.RuneCountInString(code) > 32 || strings.ContainsRune(name+code, 0) {
		h.respondWithError(w, "Проверьте имя, телефон, пароль и код приглашения", http.StatusBadRequest, errors.New("invalid registration fields"))
		return
	}
	passwordHash, err := bcrypt.GenerateFromPassword([]byte(input.Password), bcrypt.DefaultCost)
	if errors.Is(err, bcrypt.ErrPasswordTooLong) {
		h.respondWithError(w, "Пароль должен занимать не более 72 байт", http.StatusBadRequest, err)
		return
	}
	if err != nil {
		h.respondWithError(w, "Не удалось зарегистрировать пользователя", http.StatusInternalServerError, err)
		return
	}
	user, err := h.Database.RegisterUser(r.Context(), name, phone, string(passwordHash), code)
	switch {
	case errors.Is(err, database.ErrInviteUnavailable):
		h.respondWithError(w, "Код приглашения недействителен, просрочен или уже использован", http.StatusBadRequest, err)
	case errors.Is(err, database.ErrPhoneTaken):
		h.respondWithError(w, "Этот телефон уже зарегистрирован", http.StatusConflict, err)
	case err != nil:
		h.respondWithError(w, "Не удалось зарегистрировать пользователя", http.StatusInternalServerError, err)
	default:
		writeJSON(w, http.StatusCreated, user)
	}
}

func (h *Handlers) HandleLogin(w http.ResponseWriter, r *http.Request) {
	if len(h.jwtSecret) < 32 {
		h.respondWithError(w, "Вход временно недоступен", http.StatusServiceUnavailable, errors.New("JWT_SECRET is missing or too short"))
		return
	}
	var input struct {
		Phone    string `json:"phone"`
		Password string `json:"password"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	phone := strings.TrimSpace(input.Phone)
	if phone == "" || input.Password == "" || len(input.Password) > 72 ||
		utf8.RuneCountInString(phone) > 20 || strings.ContainsRune(phone, 0) {
		h.respondWithError(w, "Проверьте телефон и пароль", http.StatusBadRequest, errors.New("invalid login fields"))
		return
	}
	user, passwordHash, err := h.Database.GetUserByPhone(r.Context(), phone)
	if err != nil && !errors.Is(err, database.ErrUserNotFound) {
		h.respondWithError(w, "Не удалось выполнить вход", http.StatusInternalServerError, err)
		return
	}
	if err != nil || bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(input.Password)) != nil || !user.IsActive {
		h.respondWithError(w, "Неверный телефон или пароль", http.StatusUnauthorized, errors.New("invalid credentials"))
		return
	}
	now := time.Now()
	claims := authClaims{
		UserID: user.ID, Role: user.Role, Name: user.Name,
		RegisteredClaims: jwt.RegisteredClaims{
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(30 * 24 * time.Hour)),
		},
	}
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(h.jwtSecret)
	if err != nil {
		h.respondWithError(w, "Не удалось выполнить вход", http.StatusInternalServerError, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]string{"token": token})
}

func (h *Handlers) AuthRequired(roles ...string) func(http.Handler) http.Handler {
	return h.authRequired(false, roles)
}

func (h *Handlers) AuthRequiredWithServiceKey(roles ...string) func(http.Handler) http.Handler {
	return h.authRequired(true, roles)
}

func (h *Handlers) authRequired(allowServiceKey bool, roles []string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			var identity authIdentity
			if allowServiceKey && len(h.serviceKey) > 0 &&
				subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Service-Key")), h.serviceKey) == 1 {
				identity = authIdentity{User: models.User{Role: "admin", Name: "Telegram-бот"}}
			} else {
				claims, ok := h.authenticateBearer(w, r)
				if !ok {
					return
				}
				user, err := h.Database.GetUserByID(r.Context(), claims.UserID)
				if errors.Is(err, database.ErrUserNotFound) || (err == nil && !user.IsActive) {
					w.Header().Set("WWW-Authenticate", "Bearer")
					h.respondWithError(w, "Учётная запись недоступна", http.StatusUnauthorized, errors.New("user is missing or inactive"))
					return
				}
				if err != nil {
					h.respondWithError(w, "Не удалось проверить доступ", http.StatusServiceUnavailable, err)
					return
				}
				identity = authIdentity{User: user.User, dashboardTheme: user.DashboardTheme}
			}
			if len(roles) > 0 && !slices.Contains(roles, identity.Role) {
				h.respondWithError(w, "Недостаточно прав", http.StatusForbidden, errors.New("role is not allowed"))
				return
			}
			ctx := context.WithValue(r.Context(), authIdentityKey{}, identity)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func (h *Handlers) authenticateBearer(w http.ResponseWriter, r *http.Request) (authClaims, bool) {
	var claims authClaims
	if len(h.jwtSecret) < 32 {
		h.respondWithError(w, "Авторизация временно недоступна", http.StatusServiceUnavailable, errors.New("JWT_SECRET is missing or too short"))
		return claims, false
	}
	parts := strings.Fields(r.Header.Get("Authorization"))
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		w.Header().Set("WWW-Authenticate", "Bearer")
		h.respondWithError(w, "Требуется авторизация", http.StatusUnauthorized, errors.New("missing bearer token"))
		return claims, false
	}
	token, err := jwt.ParseWithClaims(parts[1], &claims, func(_ *jwt.Token) (any, error) {
		return h.jwtSecret, nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithExpirationRequired())
	if err != nil || !token.Valid || claims.UserID <= 0 {
		w.Header().Set("WWW-Authenticate", "Bearer")
		h.respondWithError(w, "Токен недействителен или истёк", http.StatusUnauthorized, errors.New("invalid bearer token"))
		return claims, false
	}
	return claims, true
}

func (h *Handlers) HandleMe(w http.ResponseWriter, r *http.Request) {
	identity := authenticatedIdentity(r)
	if identity.ID <= 0 {
		h.respondWithError(w, "Требуется авторизация", http.StatusUnauthorized, errors.New("missing authenticated user"))
		return
	}
	writeJSON(w, http.StatusOK, struct {
		models.User
		DashboardTheme string `json:"dashboard_theme"`
	}{User: identity.User, DashboardTheme: identity.dashboardTheme})
}

func (h *Handlers) HandleSetDashboardTheme(w http.ResponseWriter, r *http.Request) {
	var input struct {
		DashboardTheme string `json:"dashboard_theme"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1024)
	if err := decodeJSONBody(r, &input); err != nil {
		h.respondWithError(w, "Неверный формат данных", http.StatusBadRequest, err)
		return
	}
	if input.DashboardTheme != "light" && input.DashboardTheme != "dark" {
		h.respondWithError(w, "Выберите светлую или тёмную тему", http.StatusBadRequest, errors.New("invalid dashboard theme"))
		return
	}
	err := h.Database.SetDashboardTheme(r.Context(), authenticatedIdentity(r).ID, input.DashboardTheme)
	switch {
	case errors.Is(err, database.ErrUserNotFound):
		h.respondWithError(w, "Учётная запись недоступна", http.StatusUnauthorized, err)
	case err != nil:
		h.respondWithError(w, "Не удалось сохранить тему", http.StatusInternalServerError, err)
	default:
		writeJSON(w, http.StatusOK, input)
	}
}
