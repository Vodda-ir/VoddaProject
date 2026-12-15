package usecase

import (
        "context"
        "errors"
        "testing"

        "vodda/backend/internal/domain"
)

// teacherRepoStub is a minimal in-memory TeacherRepository for onboarding
// tests: only ByUserID/Update carry behaviour, everything else fails loudly.
type teacherRepoStub struct {
        byUser  map[uint]*domain.Teacher
        updated []domain.Teacher
}

func (s *teacherRepoStub) Create(ctx context.Context, t *domain.Teacher) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) Update(ctx context.Context, t *domain.Teacher) error {
        stored := s.byUser[t.UserID]
        if stored == nil {
                return domain.ErrNotFound
        }
        *stored = *t
        s.updated = append(s.updated, *t)
        return nil
}

func (s *teacherRepoStub) ByID(ctx context.Context, id uint) (*domain.Teacher, error) {
        for _, t := range s.byUser {
                if t.ID == id {
                        return t, nil
                }
        }
        return nil, domain.ErrNotFound
}

func (s *teacherRepoStub) ByUserID(ctx context.Context, userID uint) (*domain.Teacher, error) {
        if t, ok := s.byUser[userID]; ok {
                return t, nil
        }
        return nil, domain.ErrNotFound
}

func (s *teacherRepoStub) List(ctx context.Context, f domain.TeacherFilter) ([]domain.Teacher, int64, error) {
        return nil, 0, errors.New("not implemented in stub")
}

func (s *teacherRepoStub) RecomputeRating(ctx context.Context, teacherID uint) error {
        return nil
}

func (s *teacherRepoStub) Count(ctx context.Context, status domain.TeacherStatus) (int64, error) {
        return 0, nil
}

func (s *teacherRepoStub) AddService(ctx context.Context, svc *domain.Service) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) UpdateService(ctx context.Context, svc *domain.Service) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) DeleteService(ctx context.Context, teacherID, serviceID uint) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) ServiceByID(ctx context.Context, id uint) (*domain.Service, error) {
        return nil, domain.ErrNotFound
}

func (s *teacherRepoStub) OfficialServices(ctx context.Context) ([]domain.OfficialService, error) {
        return nil, nil
}

func (s *teacherRepoStub) OfficialServiceByID(ctx context.Context, id uint) (*domain.OfficialService, error) {
        return nil, domain.ErrNotFound
}

func (s *teacherRepoStub) OfficialServiceByTitle(ctx context.Context, title string) (*domain.OfficialService, error) {
        return nil, domain.ErrNotFound
}

func (s *teacherRepoStub) FreePublicServices(ctx context.Context, limit int) ([]domain.FreeServiceCard, error) {
        return nil, nil
}

func (s *teacherRepoStub) SetWorkTimes(ctx context.Context, teacherID uint, wt []domain.WorkTime) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) WorkTimes(ctx context.Context, teacherID uint) ([]domain.WorkTime, error) {
        return nil, nil
}

func (s *teacherRepoStub) AddWorkTime(ctx context.Context, wt *domain.WorkTime) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) UpdateWorkTime(ctx context.Context, wt *domain.WorkTime) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) DeleteWorkTime(ctx context.Context, teacherID, workTimeID uint) error {
        return errors.New("not implemented in stub")
}

func (s *teacherRepoStub) ListPendingServices(ctx context.Context) ([]domain.Service, error) {
        return nil, nil
}

func rejectedTeacher(userID uint) *domain.Teacher {
        return &domain.Teacher{
                ID:      9,
                UserID:  userID,
                Field:   "آموزش قرآن کریم",
                Tag:     "مدرس قرآن",
                Bio:     "سابقهٔ تدریس قرآن کریم به روش گام‌به‌گام.",
                Price30: 150000,
                Status:  domain.TeacherRejected,
                Verified: false,
        }
}

func TestResubmitMineRequeuesRejectedTeacher(t *testing.T) {
        repo := &teacherRepoStub{byUser: map[uint]*domain.Teacher{}}
        repo.byUser[11] = rejectedTeacher(11)
        uc := NewTeacherUsecase(repo, nil, nil)

        tGot, err := uc.ResubmitMine(context.Background(), 11)
        if err != nil {
                t.Fatalf("ResubmitMine returned error: %v", err)
        }
        if tGot.Status != domain.TeacherPending {
                t.Fatalf("status = %q, want pending", tGot.Status)
        }
        if tGot.Verified {
                t.Fatal("verified must be reset to false while back in moderation")
        }
        if len(repo.updated) != 1 {
                t.Fatalf("expected exactly one repository update, got %d", len(repo.updated))
        }
}

func TestResubmitMineRejectsNonRejectedAndIncompleteProfiles(t *testing.T) {
        repo := &teacherRepoStub{byUser: map[uint]*domain.Teacher{}}
        approved := rejectedTeacher(21)
        approved.Status = domain.TeacherApproved
        repo.byUser[21] = approved

        incomplete := rejectedTeacher(22)
        incomplete.Bio = "   "
        repo.byUser[22] = incomplete

        if _, err := NewTeacherUsecase(repo, nil, nil).ResubmitMine(context.Background(), 21); !errors.Is(err, domain.ErrConflict) {
                t.Fatalf("approved teacher must conflict, got %v", err)
        }
        if _, err := NewTeacherUsecase(repo, nil, nil).ResubmitMine(context.Background(), 22); !errors.Is(err, domain.ErrValidation) {
                t.Fatalf("incomplete profile must be a validation error, got %v", err)
        }
        if len(repo.updated) != 0 {
                t.Fatalf("no repository update must happen on failed resubmission, got %d", len(repo.updated))
        }
}

func TestReviewTeacherStoresReasonOnRejectAndClearsOnApprove(t *testing.T) {
        repo := &teacherRepoStub{byUser: map[uint]*domain.Teacher{}}
        pending := rejectedTeacher(31)
        pending.ID = 31
        pending.Status = domain.TeacherPending
        repo.byUser[31] = pending

        uc := NewAdminUsecase(nil, repo, nil, nil, nil, nil, AdminExtendedDeps{})
        out, err := uc.ReviewTeacher(context.Background(), 31, false, "متن معرفی خیلی کوتاه است؛ لطفاً سوابق تدریس را کامل بنویسید.")
        if err != nil {
                t.Fatalf("reject returned error: %v", err)
        }
        if out.Status != domain.TeacherRejected || out.RejectReason == "" {
                t.Fatalf("rejected profile must keep the stored reason, status=%q reason=%q", out.Status, out.RejectReason)
        }

        repo.byUser[31].Status = domain.TeacherPending
        approved, err := uc.ReviewTeacher(context.Background(), 31, true, "")
        if err != nil {
                t.Fatalf("approve returned error: %v", err)
        }
        if approved.Status != domain.TeacherApproved || approved.RejectReason != "" {
                t.Fatalf("approved profile must clear the old reason, status=%q reason=%q", approved.Status, approved.RejectReason)
        }
}
