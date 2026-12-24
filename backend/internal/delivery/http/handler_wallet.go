package http

import (
	"net/http"
	"vodda/backend/internal/domain"
	"vodda/backend/internal/platform/payment"
	"vodda/backend/internal/usecase"

	"github.com/gin-gonic/gin"
)

func (h *Handler) Transactions(c *gin.Context) {
	transactions, err := h.Wallet.Transactions(c, userID(c), queryInt(c, "limit", 30), queryInt(c, "offset", 0))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, transactions)
}

func (h *Handler) Charge(c *gin.Context) {
	var in struct {
		Amount int64 `json:"amount" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	user, err := h.Wallet.Charge(c, userID(c), in.Amount)
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, user)
}

func (h *Handler) RequestWithdrawal(c *gin.Context) {
	var in struct {
		Amount int64  `json:"amount" binding:"required"`
		Card   string `json:"card"`
		Sheba  string `json:"sheba"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	withdrawal, err := h.Wallet.RequestWithdrawal(c, userID(c), usecase.WithdrawInput{Amount: in.Amount, Card: in.Card, Sheba: in.Sheba})
	if err != nil {
		fail(c, err)
		return
	}
	created(c, withdrawal)
}

func (h *Handler) MyWithdrawals(c *gin.Context) {
	withdrawals, err := h.Wallet.MyWithdrawals(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, withdrawals)
}

// WalletTopup opens a Saman Sep order and returns the Sep payment token the
// client posts to OnlinePG. return_to optionally selects the universal app
// landing path for the gateway round-trip.
func (h *Handler) WalletTopup(c *gin.Context) {
	var in struct {
		Amount   int64  `json:"amount" binding:"required"`
		ReturnTo string `json:"return_to"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	result, err := h.Payment.CreateTopup(c, userID(c), in.Amount, in.ReturnTo)
	if err != nil {
		fail(c, err)
		return
	}
	created(c, result)
}

// MyTopups lists the caller's latest gateway top-up orders.
func (h *Handler) MyTopups(c *gin.Context) {
	orders, err := h.Payment.RecentTopups(c, userID(c), queryInt(c, "limit", 20))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, orders)
}

// SamanCallback is the public gateway back-channel. The payer's browser is
// redirected here by sep.shaparak.ir; the handler settles the order and sends
// the payer back to the wallet page. It accepts both POST form and GET query.
func (h *Handler) SamanCallback(c *gin.Context) {
	if h.Payment == nil {
		c.Redirect(http.StatusFound, "/panel/user/wallet?payment=failed")
		return
	}
	target := h.Payment.HandleCallback(c, payment.ParseCallback(c.Request))
	c.Header("Cache-Control", "no-store")
	c.Redirect(http.StatusFound, target)
}
