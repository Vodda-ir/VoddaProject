// Package token issues and verifies JWT access tokens.
package token

import (
        "errors"
        "time"

        "github.com/golang-jwt/jwt/v5"

        "vodda/backend/internal/domain"
)

// Claims is the JWT payload for an authenticated user.
type Claims struct {
        UserID uint        `json:"uid"`
        Role   domain.Role `json:"role"`
        jwt.RegisteredClaims
}

// ScopedClaims is a short-lived, purpose-bound token (bot deep links,
// mini app sessions). The scope prevents reuse as a normal access token.
type ScopedClaims struct {
        Scope string `json:"scp"`
        Ref   string `json:"ref"`
        jwt.RegisteredClaims
}

// scopedTTL caps purpose tokens even if a caller passes a larger ttl.
func scopedTTL(ttl time.Duration) time.Duration {
        if ttl <= 0 || ttl > 30*time.Minute {
                return 15 * time.Minute
        }
        return ttl
}

// GenerateScoped returns a signed purpose-bound token for ref (user id,
// session id, …). Maximum lifetime is capped at 30 minutes.
func (m *Manager) GenerateScoped(scope, ref string, ttl time.Duration) (string, error) {
        now := time.Now()
        claims := ScopedClaims{
                Scope: scope,
                Ref:   ref,
                RegisteredClaims: jwt.RegisteredClaims{
                        IssuedAt:  jwt.NewNumericDate(now),
                        ExpiresAt: jwt.NewNumericDate(now.Add(scopedTTL(ttl))),
                        Issuer:    "vodda",
                },
        }
        return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(m.secret)
}

// VerifyScoped validates a purpose-bound token and returns its ref.
// A wrong scope or a token issued as a normal access token is rejected.
func (m *Manager) VerifyScoped(scope, tokenStr string) (string, error) {
        claims := &ScopedClaims{}
        tok, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
                if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
                        return nil, errors.New("unexpected signing method")
                }
                return m.secret, nil
        })
        if err != nil || !tok.Valid || claims.Scope != scope || claims.Ref == "" {
                return "", domain.ErrUnauthorized
        }
        return claims.Ref, nil
}

// Manager creates and validates tokens.
type Manager struct {
        secret []byte
        ttl    time.Duration
}

// NewManager builds a token Manager.
func NewManager(secret string, ttl time.Duration) *Manager {
        return &Manager{secret: []byte(secret), ttl: ttl}
}

// Generate returns a signed token for the user.
func (m *Manager) Generate(userID uint, role domain.Role) (string, error) {
        now := time.Now()
        claims := Claims{
                UserID: userID,
                Role:   role,
                RegisteredClaims: jwt.RegisteredClaims{
                        IssuedAt:  jwt.NewNumericDate(now),
                        ExpiresAt: jwt.NewNumericDate(now.Add(m.ttl)),
                        Issuer:    "vodda",
                },
        }
        return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(m.secret)
}

// Verify parses and validates a token string.
func (m *Manager) Verify(tokenStr string) (*Claims, error) {
        claims := &Claims{}
        token, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
                if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
                        return nil, errors.New("unexpected signing method")
                }
                return m.secret, nil
        })
        if err != nil || !token.Valid {
                return nil, domain.ErrUnauthorized
        }
        return claims, nil
}
