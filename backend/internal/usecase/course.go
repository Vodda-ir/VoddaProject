package usecase

import (
	"context"
	"errors"
	"sort"
	"strconv"
	"strings"
	"time"

	"vodda/backend/internal/domain"
)

// ── بند ۳ — ساختار دوره ──
//
// استاد دورهٔ خود را با فهرست درس می‌سازد؛ انتشار فقط برای استاد تأییدشده
// ممکن است. ثبت‌نام قرآن‌آموز رایگان است (در فاز دو پرداخت دوره نداریم) و
// ثبت‌نام تکراری همان ثبت‌نام قبلی را برمی‌گرداند. پیشرفت با تیک‌زدن درس‌ها
// روی CSV ذخیره می‌شود و رسیدن به ۱۰۰٪ زمان تکمیل را ثبت می‌کند.

// CourseUsecase orchestrates courses, enrollments and progress (بند ۳).
type CourseUsecase struct {
	courses  domain.CourseRepository
	teachers domain.TeacherRepository
	users    domain.UserRepository
	notifs   domain.NotificationRepository
}

// NewCourseUsecase builds a CourseUsecase.
func NewCourseUsecase(c domain.CourseRepository, t domain.TeacherRepository, u domain.UserRepository) *CourseUsecase {
	return &CourseUsecase{courses: c, teachers: t, users: u}
}

// WithNotifier wires the optional notification repo for admin events.
func (uc *CourseUsecase) WithNotifier(n domain.NotificationRepository) *CourseUsecase {
	uc.notifs = n
	return uc
}

// CourseLessonInput یک درس در بدنهٔ ساخت/به‌روزرسانی دوره است.
type CourseLessonInput struct {
	Title           string `json:"title"`
	Description     string `json:"description"`
	DurationMinutes int    `json:"duration_minutes"`
}

// CourseInput بدنهٔ ساخت/به‌روزرسانی دوره از سمت استاد است.
type CourseInput struct {
	Title       string              `json:"title"`
	Description string              `json:"description"`
	Category    string              `json:"category"`
	Level       string              `json:"level"`
	Published   bool                `json:"published"`
	Lessons     []CourseLessonInput `json:"lessons"`
}

// validateCourseInput قواعد ساختار دوره را اعمال می‌کند (بند ۳).
func validateCourseInput(in CourseInput) error {
	if title := strings.TrimSpace(in.Title); len([]rune(title)) < 3 || len([]rune(title)) > 160 {
		return domain.ErrValidation
	}
	if len([]rune(strings.TrimSpace(in.Description))) > 1000 {
		return domain.ErrValidation
	}
	if len([]rune(strings.TrimSpace(in.Category))) > 60 {
		return domain.ErrValidation
	}
	if !domain.ValidCourseLevel(in.Level) {
		return domain.ErrValidation
	}
	// دوره باید بین ۱ تا ۵۰ درس داشته باشد؛ هر درس ۱۵ تا ۲۴۰ دقیقه است.
	if len(in.Lessons) < 1 || len(in.Lessons) > 50 {
		return domain.ErrValidation
	}
	for _, lesson := range in.Lessons {
		if title := strings.TrimSpace(lesson.Title); len([]rune(title)) < 3 || len([]rune(title)) > 160 {
			return domain.ErrValidation
		}
		if len([]rune(strings.TrimSpace(lesson.Description))) > 500 {
			return domain.ErrValidation
		}
		if lesson.DurationMinutes < 15 || lesson.DurationMinutes > 240 {
			return domain.ErrValidation
		}
	}
	return nil
}

// courseTeacherForUser پروفایل استاد فراخوان را می‌گیرد؛ نبودِ پروفایل خطای
// اختصاصی پلتفرم را برمی‌گرداند.
func (uc *CourseUsecase) courseTeacherForUser(ctx context.Context, userID uint) (*domain.Teacher, error) {
	t, err := uc.teachers.ByUserID(ctx, userID)
	if errors.Is(err, domain.ErrNotFound) {
		return nil, domain.ErrTeacherProfileRequired
	}
	return t, err
}

// ownCourse بررسی می‌کند دوره متعلق به استاد فراخوان باشد.
func (uc *CourseUsecase) ownCourse(ctx context.Context, teacherID, courseID uint) (*domain.Course, error) {
	course, err := uc.courses.CourseByID(ctx, courseID)
	if err != nil {
		return nil, err
	}
	if course.TeacherID != teacherID {
		return nil, domain.ErrForbidden
	}
	return course, nil
}

// lessonDomainInputs ورودی درس‌ها را به رکورد دامنه با SortOrder خودکار تبدیل می‌کند.
func lessonDomainInputs(in []CourseLessonInput) []domain.CourseLesson {
	lessons := make([]domain.CourseLesson, 0, len(in))
	for i, lesson := range in {
		lessons = append(lessons, domain.CourseLesson{
			Title:           strings.TrimSpace(lesson.Title),
			Description:     strings.TrimSpace(lesson.Description),
			DurationMinutes: lesson.DurationMinutes,
			SortOrder:       i + 1,
		})
	}
	return lessons
}

// CreateCourse دورهٔ جدید استاد را می‌سازد؛ قاعدهٔ انتشار: فقط استاد تأییدشده.
func (uc *CourseUsecase) CreateCourse(ctx context.Context, userID uint, in CourseInput) (*domain.Course, error) {
	teacher, err := uc.courseTeacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	if err := validateCourseInput(in); err != nil {
		return nil, err
	}
	if in.Published && teacher.Status != domain.TeacherApproved {
		return nil, domain.ErrForbidden
	}
	course := &domain.Course{
		TeacherID:   teacher.ID,
		Title:       strings.TrimSpace(in.Title),
		Description: strings.TrimSpace(in.Description),
		Category:    strings.TrimSpace(in.Category),
		Level:       in.Level,
		Published:   in.Published,
		Lessons:     lessonDomainInputs(in.Lessons),
	}
	if err := uc.courses.CreateCourse(ctx, course); err != nil {
		return nil, err
	}
	return uc.courses.CourseByID(ctx, course.ID)
}

// UpdateCourse دورهٔ استاد را به‌روز می‌کند؛ درس‌ها به‌صورت کامل جایگزین می‌شوند.
func (uc *CourseUsecase) UpdateCourse(ctx context.Context, userID, courseID uint, in CourseInput) (*domain.Course, error) {
	teacher, err := uc.courseTeacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	course, err := uc.ownCourse(ctx, teacher.ID, courseID)
	if err != nil {
		return nil, err
	}
	if err := validateCourseInput(in); err != nil {
		return nil, err
	}
	// قاعدهٔ انتشار روی به‌روزرسانی هم برقرار است.
	if in.Published && teacher.Status != domain.TeacherApproved {
		return nil, domain.ErrForbidden
	}
	course.Title = strings.TrimSpace(in.Title)
	course.Description = strings.TrimSpace(in.Description)
	course.Category = strings.TrimSpace(in.Category)
	course.Level = in.Level
	course.Published = in.Published
	if err := uc.courses.UpdateCourse(ctx, course); err != nil {
		return nil, err
	}
	if err := uc.courses.ReplaceLessons(ctx, course.ID, lessonDomainInputs(in.Lessons)); err != nil {
		return nil, err
	}
	return uc.courses.CourseByID(ctx, course.ID)
}

// DeleteCourse دورهٔ استاد را با همهٔ درس‌ها و ثبت‌نام‌ها حذف می‌کند.
func (uc *CourseUsecase) DeleteCourse(ctx context.Context, userID, courseID uint) error {
	teacher, err := uc.courseTeacherForUser(ctx, userID)
	if err != nil {
		return err
	}
	if _, err := uc.ownCourse(ctx, teacher.ID, courseID); err != nil {
		return err
	}
	return uc.courses.DeleteCourse(ctx, courseID)
}

// ── نمای پاسخ‌ها ──

// CourseTeacherView نمای عمومی استاد در فهرست دوره‌هاست.
type CourseTeacherView struct {
	ID        uint    `json:"id"`
	Name      string  `json:"name"`
	AvatarURL string  `json:"avatar_url"`
	Tier      string  `json:"tier"`
	Rating    float64 `json:"rating"`
}

// CourseDetailTeacher نسخهٔ کامل‌تر نمای استاد در صفحهٔ دوره است.
type CourseDetailTeacher struct {
	ID        uint    `json:"id"`
	Name      string  `json:"name"`
	AvatarURL string  `json:"avatar_url"`
	Tier      string  `json:"tier"`
	Rating    float64 `json:"rating"`
	Level     string  `json:"level"`
	City      string  `json:"city"`
}

// CourseSummary یک ردیف فهرست عمومی دوره است.
type CourseSummary struct {
	ID            uint              `json:"id"`
	Title         string            `json:"title"`
	Description   string            `json:"description"`
	Category      string            `json:"category"`
	Level         string            `json:"level"`
	Published     bool              `json:"published"`
	Price         int64             `json:"price"`
	LessonsCount  int               `json:"lessons_count"`
	EnrolledCount int64             `json:"enrolled_count"`
	Teacher       CourseTeacherView `json:"teacher"`
}

// CourseDetailView بدنهٔ کامل دوره در صفحهٔ دوره است.
type CourseDetailView struct {
	ID            uint                  `json:"id"`
	Title         string                `json:"title"`
	Description   string                `json:"description"`
	Category      string                `json:"category"`
	Level         string                `json:"level"`
	Published     bool                  `json:"published"`
	Price         int64                 `json:"price"`
	LessonsCount  int                   `json:"lessons_count"`
	EnrolledCount int64                 `json:"enrolled_count"`
	Teacher       CourseDetailTeacher   `json:"teacher"`
	Lessons       []domain.CourseLesson `json:"lessons"`
}

// CourseDetailPayload پاسخ GET /courses/:id است؛ Enrollment فقط برای
// فراخوانِ احرازشده و ثبت‌نام‌شده پر می‌شود و در غیر این صورت null است.
type CourseDetailPayload struct {
	Course     CourseDetailView `json:"course"`
	Enrollment *EnrollmentView  `json:"enrollment"`
}

// EnrollmentView نمای پیشرفت ثبت‌نام است.
type EnrollmentView struct {
	CourseID           uint       `json:"course_id"`
	CompletedLessonIDs []uint     `json:"completed_lesson_ids"`
	CompletedLessons   int        `json:"completed_lessons"`
	Percent            int        `json:"percent"`
	CompletedAt        *time.Time `json:"completed_at,omitempty"`
}

// progressPercent درصد پیشرفت را از شمار درس‌های کامل‌شده می‌سازد.
func progressPercent(completed, total int) int {
	if total <= 0 || completed <= 0 {
		return 0
	}
	if completed >= total {
		return 100
	}
	return completed * 100 / total
}

// enrollmentView نمای پیشرفت را از رکورد ثبت‌نام می‌سازد.
func enrollmentView(e *domain.CourseEnrollment, lessonsCount int) *EnrollmentView {
	return &EnrollmentView{
		CourseID:           e.CourseID,
		CompletedLessonIDs: e.TickList,
		CompletedLessons:   len(e.TickList),
		Percent:            progressPercent(len(e.TickList), lessonsCount),
		CompletedAt:        e.CompletedAt,
	}
}

func teacherView(t *domain.Teacher) CourseTeacherView {
	view := CourseTeacherView{Tier: t.Tier, Rating: t.Rating}
	if t.User != nil {
		view.Name = t.User.Name
		view.AvatarURL = t.User.AvatarURL
	}
	return view
}

func detailTeacherView(t *domain.Teacher) CourseDetailTeacher {
	view := CourseDetailTeacher{Tier: t.Tier, Rating: t.Rating, Level: t.Level, City: t.City}
	if t.User != nil {
		view.Name = t.User.Name
		view.AvatarURL = t.User.AvatarURL
	}
	return view
}

// courseSummaries فهرست ردیف‌های عمومی را با شمار ثبت‌نام‌ها می‌سازد.
func (uc *CourseUsecase) courseSummaries(ctx context.Context, courses []domain.Course) ([]CourseSummary, error) {
	ids := make([]uint, 0, len(courses))
	for _, course := range courses {
		ids = append(ids, course.ID)
	}
	counts, err := uc.courses.EnrollmentCounts(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]CourseSummary, 0, len(courses))
	for i := range courses {
		course := &courses[i]
		out = append(out, CourseSummary{
			ID:            course.ID,
			Title:         course.Title,
			Description:   course.Description,
			Category:      course.Category,
			Level:         course.Level,
			Published:     course.Published,
			Price:         course.Price,
			LessonsCount:  len(course.Lessons),
			EnrolledCount: counts[course.ID],
			Teacher:       teacherView(course.Teacher),
		})
	}
	return out, nil
}

// ListCourses فهرست عمومی دوره‌های منتشرشده با فیلترهای اختیاری است.
func (uc *CourseUsecase) ListCourses(ctx context.Context, category, level string, teacherID uint) ([]CourseSummary, error) {
	courses, _, err := uc.courses.PublishedCourses(ctx, domain.CourseFilter{
		Category:  strings.TrimSpace(category),
		Level:     strings.TrimSpace(level),
		TeacherID: teacherID,
		Limit:     100,
	})
	if err != nil {
		return nil, err
	}
	return uc.courseSummaries(ctx, courses)
}

// CourseDetail صفحهٔ عمومی دوره را می‌سازد؛ دورهٔ منتشرنشده فقط برای استاد
// مالک (پیش‌نمایش) دیده می‌شود و برای بقیه مثل «یافت نشد» برخورد می‌کند.
func (uc *CourseUsecase) CourseDetail(ctx context.Context, courseID, callerID uint) (*CourseDetailPayload, error) {
	course, err := uc.courses.CourseByID(ctx, courseID)
	if err != nil {
		return nil, err
	}
	if !course.Published && (callerID == 0 || course.Teacher == nil || course.Teacher.UserID != callerID) {
		return nil, domain.ErrNotFound
	}
	count, err := uc.courses.CountEnrollments(ctx, course.ID)
	if err != nil {
		return nil, err
	}
	lessons := course.Lessons
	if lessons == nil {
		lessons = []domain.CourseLesson{}
	}
	payload := &CourseDetailPayload{
		Course: CourseDetailView{
			ID:            course.ID,
			Title:         course.Title,
			Description:   course.Description,
			Category:      course.Category,
			Level:         course.Level,
			Published:     course.Published,
			Price:         course.Price,
			LessonsCount:  len(course.Lessons),
			EnrolledCount: count,
			Teacher:       detailTeacherView(course.Teacher),
			Lessons:       lessons,
		},
	}
	// پیشرفت فقط برای فراخوان احرازشده برگردانده می‌شود.
	if callerID > 0 {
		if e, err := uc.courses.Enrollment(ctx, course.ID, callerID); err == nil && e != nil {
			payload.Enrollment = enrollmentView(e, len(course.Lessons))
		} else if !errors.Is(err, domain.ErrNotFound) {
			return nil, err
		}
	}
	return payload, nil
}

// Enroll قرآن‌آموز را در دورهٔ منتشرشده ثبت‌نام می‌کند؛ استاد نمی‌تواند در
// دورهٔ خودش ثبت‌نام کند و ثبت‌نام تکراری همان رکورد قبلی را برمی‌گرداند.
func (uc *CourseUsecase) Enroll(ctx context.Context, learnerID, courseID uint) (*EnrollmentView, error) {
	course, err := uc.courses.CourseByID(ctx, courseID)
	if err != nil {
		return nil, err
	}
	if !course.Published {
		return nil, domain.ErrNotFound
	}
	if course.Teacher != nil && course.Teacher.UserID == learnerID {
		return nil, domain.ErrForbidden
	}
	if existing, err := uc.courses.Enrollment(ctx, course.ID, learnerID); err == nil && existing != nil {
		return enrollmentView(existing, len(course.Lessons)), nil
	} else if !errors.Is(err, domain.ErrNotFound) {
		return nil, err
	}
	e := &domain.CourseEnrollment{CourseID: course.ID, LearnerID: learnerID}
	if err := uc.courses.CreateEnrollment(ctx, e); err != nil {
		return nil, err
	}
	e.Normalize()
	return enrollmentView(e, len(course.Lessons)), nil
}

// LeaveCourse ثبت‌نام قرآن‌آموز را از دوره حذف می‌کند.
func (uc *CourseUsecase) LeaveCourse(ctx context.Context, learnerID, courseID uint) error {
	return uc.courses.DeleteEnrollment(ctx, courseID, learnerID)
}

// ToggleProgress تیک یک درس را می‌زند یا برمی‌دارد؛ رسیدن به ۱۰۰٪ زمان تکمیل
// را ثبت و افت از ۱۰۰٪ آن را پاک می‌کند.
func (uc *CourseUsecase) ToggleProgress(ctx context.Context, learnerID, courseID, lessonID uint, done bool) (*EnrollmentView, error) {
	course, err := uc.courses.CourseByID(ctx, courseID)
	if err != nil {
		return nil, err
	}
	e, err := uc.courses.Enrollment(ctx, course.ID, learnerID)
	if err != nil {
		return nil, err
	}
	// درس باید متعلق به همین دوره باشد.
	known := false
	for _, lesson := range course.Lessons {
		if lesson.ID == lessonID {
			known = true
			break
		}
	}
	if !known {
		return nil, domain.ErrValidation
	}

	ticks := make(map[uint]bool, len(course.Lessons))
	for _, id := range e.TickList {
		ticks[id] = true
	}
	ticks[lessonID] = done
	ids := make([]uint, 0, len(ticks))
	for id, on := range ticks {
		if on && id > 0 {
			ids = append(ids, id)
		}
	}
	sort.Slice(ids, func(i, j int) bool { return ids[i] < ids[j] })
	e.TickList = ids
	e.ProgressTicks = joinTicks(ids)
	if len(course.Lessons) > 0 && progressPercent(len(ids), len(course.Lessons)) >= 100 {
		if e.CompletedAt == nil {
			now := time.Now()
			e.CompletedAt = &now
		}
	} else {
		e.CompletedAt = nil
	}
	if err := uc.courses.SaveEnrollment(ctx, e); err != nil {
		return nil, err
	}
	return enrollmentView(e, len(course.Lessons)), nil
}

// joinTicks CSV شناسهٔ درس‌های تیک‌خورده را می‌سازد.
func joinTicks(ids []uint) string {
	parts := make([]string, 0, len(ids))
	for _, id := range ids {
		parts = append(parts, strconv.FormatUint(uint64(id), 10))
	}
	return strings.Join(parts, ",")
}

// MyEnrollmentCourse نمای دوره در فهرست ثبت‌نام‌های قرآن‌آموز است.
type MyEnrollmentCourse struct {
	ID               uint   `json:"id"`
	Title            string `json:"title"`
	Category         string `json:"category"`
	Level            string `json:"level"`
	LessonsCount     int    `json:"lessons_count"`
	TeacherName      string `json:"teacher_name"`
	TeacherAvatarURL string `json:"teacher_avatar_url"`
}

// MyEnrollmentItem یک ردیف فهرست ثبت‌نام‌های قرآن‌آموز است.
type MyEnrollmentItem struct {
	Course           MyEnrollmentCourse `json:"course"`
	CompletedLessons int                `json:"completed_lessons"`
	LessonsCount     int                `json:"lessons_count"`
	Percent          int                `json:"percent"`
	CompletedAt      *time.Time         `json:"completed_at"`
}

// MyEnrollments همهٔ ثبت‌نام‌های قرآن‌آموز را همراه پیشرفت برمی‌گرداند.
func (uc *CourseUsecase) MyEnrollments(ctx context.Context, learnerID uint) ([]MyEnrollmentItem, error) {
	enrollments, err := uc.courses.EnrollmentsOfLearner(ctx, learnerID)
	if err != nil {
		return nil, err
	}
	out := make([]MyEnrollmentItem, 0, len(enrollments))
	for i := range enrollments {
		e := &enrollments[i]
		item := MyEnrollmentItem{CompletedAt: e.CompletedAt}
		if course := e.Course; course != nil {
			item.LessonsCount = len(course.Lessons)
			item.Course = MyEnrollmentCourse{
				ID:       course.ID,
				Title:    course.Title,
				Category: course.Category,
				Level:    course.Level,
			}
			if course.Teacher != nil && course.Teacher.User != nil {
				item.Course.TeacherName = course.Teacher.User.Name
				item.Course.TeacherAvatarURL = course.Teacher.User.AvatarURL
			}
		}
		item.CompletedLessons = len(e.TickList)
		item.Percent = progressPercent(len(e.TickList), item.LessonsCount)
		out = append(out, item)
	}
	return out, nil
}

// TeacherCourseItem یک ردیف فهرست دوره‌های استاد است.
type TeacherCourseItem struct {
	ID            uint                  `json:"id"`
	Title         string                `json:"title"`
	Description   string                `json:"description"`
	Category      string                `json:"category"`
	Level         string                `json:"level"`
	Published     bool                  `json:"published"`
	Price         int64                 `json:"price"`
	Lessons       []domain.CourseLesson `json:"lessons"`
	EnrolledCount int64                 `json:"enrolled_count"`
	CreatedAt     time.Time             `json:"created_at"`
}

// MyCourses همهٔ دوره‌های استاد را با درس‌ها و شمار ثبت‌نام برمی‌گرداند.
func (uc *CourseUsecase) MyCourses(ctx context.Context, userID uint) ([]TeacherCourseItem, error) {
	teacher, err := uc.courseTeacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	courses, err := uc.courses.CoursesOfTeacher(ctx, teacher.ID)
	if err != nil {
		return nil, err
	}
	ids := make([]uint, 0, len(courses))
	for _, course := range courses {
		ids = append(ids, course.ID)
	}
	counts, err := uc.courses.EnrollmentCounts(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]TeacherCourseItem, 0, len(courses))
	for _, course := range courses {
		lessons := course.Lessons
		if lessons == nil {
			lessons = []domain.CourseLesson{}
		}
		out = append(out, TeacherCourseItem{
			ID:            course.ID,
			Title:         course.Title,
			Description:   course.Description,
			Category:      course.Category,
			Level:         course.Level,
			Published:     course.Published,
			Price:         course.Price,
			Lessons:       lessons,
			EnrolledCount: counts[course.ID],
			CreatedAt:     course.CreatedAt,
		})
	}
	return out, nil
}

// CourseLearnerView نمای قرآن‌آموز در فهرست ثبت‌نام‌شدگان دوره است.
type CourseLearnerView struct {
	ID        uint   `json:"id"`
	Name      string `json:"name"`
	AvatarURL string `json:"avatar_url"`
}

// CourseEnrolleeItem یک ردیف فهرست ثبت‌نام‌شدگان دوره برای استاد است.
type CourseEnrolleeItem struct {
	ID                 uint              `json:"id"`
	Learner            CourseLearnerView `json:"learner"`
	CompletedLessonIDs []uint            `json:"completed_lesson_ids"`
	Percent            int               `json:"percent"`
	EnrolledAt         time.Time         `json:"enrolled_at"`
}

// CourseEnrollees ثبت‌نام‌شدگان دورهٔ خود استاد را با پیشرفت برمی‌گرداند.
func (uc *CourseUsecase) CourseEnrollees(ctx context.Context, userID, courseID uint) ([]CourseEnrolleeItem, error) {
	teacher, err := uc.courseTeacherForUser(ctx, userID)
	if err != nil {
		return nil, err
	}
	course, err := uc.ownCourse(ctx, teacher.ID, courseID)
	if err != nil {
		return nil, err
	}
	enrollments, err := uc.courses.EnrollmentsOfCourse(ctx, course.ID)
	if err != nil {
		return nil, err
	}
	out := make([]CourseEnrolleeItem, 0, len(enrollments))
	for i := range enrollments {
		e := &enrollments[i]
		item := CourseEnrolleeItem{
			ID:                 e.ID,
			CompletedLessonIDs: e.TickList,
			Percent:            progressPercent(len(e.TickList), len(course.Lessons)),
			EnrolledAt:         e.CreatedAt,
		}
		if e.Learner != nil {
			item.Learner = CourseLearnerView{
				ID:        e.Learner.ID,
				Name:      e.Learner.Name,
				AvatarURL: e.Learner.AvatarURL,
			}
		}
		out = append(out, item)
	}
	return out, nil
}
