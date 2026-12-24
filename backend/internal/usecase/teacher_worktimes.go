package usecase

import (
	"context"
	"time"
	"vodda/backend/internal/domain"
)

// SetWorkTimes replaces the teacher's availability slots after validating the
// complete schedule and rejecting overlapping ranges.
func (uc *TeacherUsecase) SetWorkTimes(ctx context.Context, userID uint, wt []domain.WorkTime) error {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	if err := validateWorkTimeSet(wt, 0); err != nil {
		return err
	}
	for i := range wt {
		wt[i].Active = true
	}
	return uc.teachers.SetWorkTimes(ctx, t.ID, wt)
}

// WorkTimes returns availability only for a public teacher profile.
func (uc *TeacherUsecase) WorkTimes(ctx context.Context, teacherID uint) ([]domain.WorkTime, error) {
	t, err := uc.teachers.ByID(ctx, teacherID)
	if err != nil {
		return nil, err
	}
	if !publicTeacher(t) {
		return nil, domain.ErrNotFound
	}
	return uc.teachers.WorkTimes(ctx, teacherID)
}

// AddWorkTime creates a single availability slot.
func (uc *TeacherUsecase) AddWorkTime(ctx context.Context, userID uint, wt *domain.WorkTime) error {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	wt.ID = 0
	wt.TeacherID = t.ID
	wt.Active = true
	existing, err := uc.teachers.WorkTimes(ctx, t.ID)
	if err != nil {
		return err
	}
	if err := validateWorkTimeSet(append(existing, *wt), 0); err != nil {
		return err
	}
	return uc.teachers.AddWorkTime(ctx, wt)
}

// UpdateWorkTime updates a single availability slot.
func (uc *TeacherUsecase) UpdateWorkTime(ctx context.Context, userID uint, wt *domain.WorkTime) error {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	wt.TeacherID = t.ID
	wt.Active = true
	existing, err := uc.teachers.WorkTimes(ctx, t.ID)
	if err != nil {
		return err
	}
	found := false
	candidate := make([]domain.WorkTime, 0, len(existing))
	for _, slot := range existing {
		if slot.ID == wt.ID {
			found = true
			candidate = append(candidate, *wt)
		} else {
			candidate = append(candidate, slot)
		}
	}
	if !found {
		return domain.ErrNotFound
	}
	if err := validateWorkTimeSet(candidate, 0); err != nil {
		return err
	}
	return uc.teachers.UpdateWorkTime(ctx, wt)
}

// DeleteWorkTime deletes a single availability slot.
func (uc *TeacherUsecase) DeleteWorkTime(ctx context.Context, userID uint, workTimeID uint) error {
	t, err := uc.teacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	return uc.teachers.DeleteWorkTime(ctx, t.ID, workTimeID)
}

func validateWorkTimeSet(slots []domain.WorkTime, ignoredID uint) error {
	for i := range slots {
		if slots[i].ID == ignoredID {
			continue
		}
		from, to, err := workTimeMinutes(slots[i])
		if err != nil {
			return err
		}
		for j := i + 1; j < len(slots); j++ {
			if slots[j].ID == ignoredID || slots[i].Weekday != slots[j].Weekday {
				continue
			}
			otherFrom, otherTo, err := workTimeMinutes(slots[j])
			if err != nil {
				return err
			}
			if from < otherTo && to > otherFrom {
				return domain.ErrConflict
			}
		}
	}
	return nil
}

func workTimeMinutes(slot domain.WorkTime) (int, int, error) {
	if slot.Weekday < 0 || slot.Weekday > 6 {
		return 0, 0, domain.ErrValidation
	}
	fromTime, err := time.Parse("15:04", slot.FromTime)
	if err != nil {
		return 0, 0, domain.ErrValidation
	}
	toTime, err := time.Parse("15:04", slot.ToTime)
	if err != nil {
		return 0, 0, domain.ErrValidation
	}
	from := fromTime.Hour()*60 + fromTime.Minute()
	to := toTime.Hour()*60 + toTime.Minute()
	if from >= to {
		return 0, 0, domain.ErrValidation
	}
	return from, to, nil
}
