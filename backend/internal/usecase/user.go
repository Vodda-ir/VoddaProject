package usecase

import (
        "context"
        "errors"
        "strconv"
        "strings"

        "vodda/backend/internal/domain"
)

// UserUsecase handles account profile operations.
type UserUsecase struct {
        users      domain.UserRepository
        teachers   domain.TeacherRepository
        onboarding domain.TeacherOnboardingRepository
        // notifs برای آگاه‌سازی مدیران از درخواست‌های استادی جدید است؛ اختیاری.
        notifs domain.NotificationRepository
}

// NewUserUsecase builds a UserUsecase. Production injects an onboarding
// transaction boundary; the optional argument keeps isolated mocks compatible.
func NewUserUsecase(u domain.UserRepository, t domain.TeacherRepository, onboarding ...domain.TeacherOnboardingRepository) *UserUsecase {
        var transaction domain.TeacherOnboardingRepository
        if len(onboarding) > 0 {
                transaction = onboarding[0]
        }
        return &UserUsecase{users: u, teachers: t, onboarding: transaction}
}

// WithNotifier wires the optional notification repo used to alert admins when
// a new teacher application arrives.
func (uc *UserUsecase) WithNotifier(n domain.NotificationRepository) *UserUsecase {
        uc.notifs = n
        return uc
}

// CurrentUserState is the authenticated account plus server-authoritative
// onboarding state. Embedding User keeps the existing /me JSON shape intact
// while exposing need_profile for web and native session restore.
type CurrentUserState struct {
        *domain.User
        NeedProfile bool `json:"need_profile"`
}

// NeedsProfile is the single business rule for basic account completion.
// Keeping it in the usecase layer prevents OTP verification and session restore
// from drifting apart over time.
func NeedsProfile(user *domain.User) bool {
        return user == nil || strings.TrimSpace(user.Name) == ""
}

// Me returns the current user together with authoritative onboarding state.
func (uc *UserUsecase) Me(ctx context.Context, id uint) (*CurrentUserState, error) {
        u, err := uc.users.ByID(ctx, id)
        if err != nil {
                return nil, err
        }
        return &CurrentUserState{User: u, NeedProfile: NeedsProfile(u)}, nil
}

// UpdateProfileInput carries editable profile fields.
type UpdateProfileInput struct {
        Name      string
        City      string
        Bio       string
        AvatarURL string
}

// UpdateProfile mutates the user's basic profile.
func (uc *UserUsecase) UpdateProfile(ctx context.Context, id uint, in UpdateProfileInput) (*domain.User, error) {
        name := strings.TrimSpace(in.Name)
        city := strings.TrimSpace(in.City)
        bio := strings.TrimSpace(in.Bio)
        avatarURL := strings.TrimSpace(in.AvatarURL)
        if len([]rune(name)) > 120 || len([]rune(city)) > 80 || len([]rune(bio)) > 500 {
                return nil, domain.ErrValidation
        }
        if avatarURL != "" && (!strings.HasPrefix(avatarURL, "/uploads/avatars/") || strings.Contains(avatarURL, "..")) {
                return nil, domain.ErrValidation
        }

        u, err := uc.users.ByID(ctx, id)
        if err != nil {
                return nil, err
        }
        if name != "" {
                u.Name = name
        }
        u.City = city
        u.Bio = bio
        if avatarURL != "" {
                u.AvatarURL = avatarURL
        }
        if err := uc.users.Update(ctx, u); err != nil {
                return nil, err
        }
        return u, nil
}

// BecomeTeacherInput is the teacher onboarding payload.
type BecomeTeacherInput struct {
        Field     string
        Tag       string
        Level     string
        City      string
        Bio       string
        Skills    []string
        Price30   int64
        Price60   int64
        Female    bool
        Available *bool
        // Optional master-switches surfaced in the teacher dashboard. Nil =
        // leave the stored value untouched.
        InstantEnabled *bool
        FreeEnabled    *bool
        // ── بند ۵ — پروفایل استاد نسخهٔ دو ──
        Education       string
        Certificates    []string
        ExperienceYears int
        Languages       []string
        IntroVideoURL   string
        TeachingStyle   string
}

// BecomeTeacher promotes a learner to a pending teacher profile. In production,
// profile creation and role promotion are committed atomically.
func (uc *UserUsecase) BecomeTeacher(ctx context.Context, userID uint, in BecomeTeacherInput) (*domain.Teacher, error) {
        in.Field = strings.TrimSpace(in.Field)
        in.Tag = strings.TrimSpace(in.Tag)
        in.Level = strings.TrimSpace(in.Level)
        in.City = strings.TrimSpace(in.City)
        in.Bio = strings.TrimSpace(in.Bio)
        if in.Field == "" || in.Bio == "" || in.Price30 <= 0 {
                return nil, domain.ErrValidation
        }
        if err := validateTeacherProfileInput(in); err != nil {
                return nil, err
        }
        if existing, err := uc.teachers.ByUserID(ctx, userID); err == nil {
                return existing, domain.ErrConflict
        } else if !errors.Is(err, domain.ErrNotFound) {
                return nil, err
        }
        // نام متقاضی برای متن نوتیف ادمین لازم است.
        applicant, err := uc.users.ByID(ctx, userID)
        if err != nil {
                return nil, err
        }

        cleanSkills := make([]string, 0, len(in.Skills))
        seenSkills := make(map[string]struct{}, len(in.Skills))
        for _, skill := range in.Skills {
                if value := strings.TrimSpace(skill); value != "" {
                        if _, exists := seenSkills[value]; exists {
                                continue
                        }
                        seenSkills[value] = struct{}{}
                        cleanSkills = append(cleanSkills, value)
                }
        }
        // ── بند ۵ — پروفایل استاد نسخهٔ دو ── گواهی‌ها و زبان‌ها CSV ذخیره می‌شوند.
        cleanCertificates := make([]string, 0, len(in.Certificates))
        for _, item := range in.Certificates {
                if value := strings.TrimSpace(item); value != "" {
                        cleanCertificates = append(cleanCertificates, value)
                }
        }
        cleanLanguages := make([]string, 0, len(in.Languages))
        for _, item := range in.Languages {
                if value := strings.TrimSpace(item); value != "" {
                        cleanLanguages = append(cleanLanguages, value)
                }
        }
        t := &domain.Teacher{
                UserID:          userID,
                Field:           in.Field,
                Tag:             in.Tag,
                Level:           in.Level,
                City:            in.City,
                Bio:             in.Bio,
                Skills:          strings.Join(cleanSkills, ","),
                Price30:         in.Price30,
                Price60:         in.Price60,
                Female:          in.Female,
                Education:       strings.TrimSpace(in.Education),
                Certificates:    strings.Join(cleanCertificates, ","),
                ExperienceYears: in.ExperienceYears,
                Languages:       strings.Join(cleanLanguages, ","),
                IntroVideoURL:   strings.TrimSpace(in.IntroVideoURL),
                TeachingStyle:   strings.TrimSpace(in.TeachingStyle),
                Status:          domain.TeacherPending,
                Verified:        false,
                Available:       true,
        }

        if uc.onboarding != nil {
                if err := uc.onboarding.CreateTeacherProfile(ctx, userID, t); err != nil {
                        return nil, err
                }
                uc.notifyNewApplication(ctx, applicant, t)
                return t, nil
        }

        // Compatibility fallback for isolated repository mocks.
        if err := uc.teachers.Create(ctx, t); err != nil {
                return nil, err
        }
        u, err := uc.users.ByID(ctx, userID)
        if err != nil {
                return nil, err
        }
        u.Role = domain.RoleTeacher
        if err := uc.users.Update(ctx, u); err != nil {
                return nil, err
        }
        uc.notifyNewApplication(ctx, u, t)
        return t, nil
}

// notifyNewApplication alerts every admin that a teacher application is waiting
// for review. Without this, applications sat unnoticed until an admin manually
// browsed the directory.
func (uc *UserUsecase) notifyNewApplication(ctx context.Context, u *domain.User, t *domain.Teacher) {
        if u == nil || t == nil {
                return
        }
        name := strings.TrimSpace(u.Name)
        if name == "" {
                name = "کاربر #" + strconv.FormatUint(uint64(u.ID), 10)
        }
        NotifyAdminsTyped(ctx, uc.notifs, uc.users, "teachers", "درخواست استادی جدید",
                "«"+name+"» با حوزهٔ «"+t.Field+"» برای تدریس در وُدّا ثبت‌نام کرده است. لطفاً در بخش مدیریت اساتید بررسی و تأیید کنید.")
}
