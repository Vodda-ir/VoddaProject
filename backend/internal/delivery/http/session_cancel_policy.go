package http

import (
	"github.com/gin-gonic/gin"

	"vodda/backend/internal/usecase"
)

// cancelSessionBeforeStartHandler مسیر لغو قرآن‌آموز با سیاست پله‌ای بند ۱۰ —
// پاسخ شامل پیش‌نمایش پلهٔ بازگشت وجه است تا سابقهٔ هر لغو قابل حسابرسی باشد.
func cancelSessionBeforeStartHandler(sessions *usecase.SessionUsecase) gin.HandlerFunc {
	return func(c *gin.Context) {
		session, preview, err := sessions.CancelAsLearner(c, userID(c), paramID(c))
		if err != nil {
			fail(c, err)
			return
		}
		ok(c, gin.H{"session": session, "refund": preview})
	}
}
