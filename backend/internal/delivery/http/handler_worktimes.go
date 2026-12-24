package http

import (
	"vodda/backend/internal/domain"

	"github.com/gin-gonic/gin"
)

func (h *Handler) SetWorkTimes(c *gin.Context) {
	var in struct {
		Slots []struct {
			Weekday int    `json:"weekday"`
			From    string `json:"from" binding:"required"`
			To      string `json:"to" binding:"required"`
		} `json:"slots"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	workTimes := make([]domain.WorkTime, 0, len(in.Slots))
	for _, slot := range in.Slots {
		workTimes = append(workTimes, domain.WorkTime{Weekday: slot.Weekday, FromTime: slot.From, ToTime: slot.To, Active: true})
	}
	if err := h.Teacher.SetWorkTimes(c, userID(c), workTimes); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"saved": len(workTimes)})
}

func (h *Handler) MyWorkTimes(c *gin.Context) {
	workTimes, err := h.Teacher.MyWorkTimes(c, userID(c))
	if err != nil {
		fail(c, err)
		return
	}
	ok(c, workTimes)
}

func (h *Handler) AddWorkTime(c *gin.Context) {
	var in struct {
		Weekday int    `json:"weekday"`
		From    string `json:"from" binding:"required"`
		To      string `json:"to" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	workTime := &domain.WorkTime{Weekday: in.Weekday, FromTime: in.From, ToTime: in.To, Active: true}
	if err := h.Teacher.AddWorkTime(c, userID(c), workTime); err != nil {
		fail(c, err)
		return
	}
	created(c, workTime)
}

func (h *Handler) UpdateWorkTime(c *gin.Context) {
	var in struct {
		Weekday int    `json:"weekday"`
		From    string `json:"from" binding:"required"`
		To      string `json:"to" binding:"required"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		fail(c, domain.ErrValidation)
		return
	}
	workTime := &domain.WorkTime{ID: paramID(c), Weekday: in.Weekday, FromTime: in.From, ToTime: in.To, Active: true}
	if err := h.Teacher.UpdateWorkTime(c, userID(c), workTime); err != nil {
		fail(c, err)
		return
	}
	ok(c, workTime)
}

func (h *Handler) DeleteWorkTime(c *gin.Context) {
	if err := h.Teacher.DeleteWorkTime(c, userID(c), paramID(c)); err != nil {
		fail(c, err)
		return
	}
	ok(c, gin.H{"deleted": true})
}
