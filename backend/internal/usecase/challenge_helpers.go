package usecase

import "math"

func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

func trimSpace(s string) string {
	start, end := 0, len(s)
	for start < end && (s[start] == ' ' || s[start] == '\t' || s[start] == '\n' || s[start] == '\r') {
		start++
	}
	for end > start && (s[end-1] == ' ' || s[end-1] == '\t' || s[end-1] == '\n' || s[end-1] == '\r') {
		end--
	}
	return s[start:end]
}

// capRunes متن را به حداکثر تعداد نویسهٔ مجاز ستون‌های دیتابیس (شمارش روانه‌ای)
// محدود می‌کند تا درج فارسی خطا ندهد.
func capRunes(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

func intFa(v int) string {
	digits := []byte("۰۱۲۳۴۵۶۷۸۹")
	out := make([]byte, 0, 12)
	n := v
	if n == 0 {
		return "۰"
	}
	negative := n < 0
	if negative {
		n = -n
	}
	buf := [20]byte{}
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = digits[n%10]
		n /= 10
	}
	if negative {
		i--
		buf[i] = '-'
	}
	out = append(out, buf[i:]...)
	return string(out)
}

func faNumber1(v float64) string {
	whole := int(v)
	frac := int(math.Round((v - float64(whole)) * 10))
	if frac >= 10 {
		whole++
		frac = 0
	}
	if frac == 0 {
		return intFa(whole)
	}
	return intFa(whole) + "." + intFa(frac)
}

func faHourCount(hours int) string {
	if hours%24 == 0 && hours >= 24 {
		days := hours / 24
		return intFa(days) + " روز"
	}
	return intFa(hours) + " ساعت"
}

func faRank(rank uint) string {
	switch rank {
	case 1:
		return "اول"
	case 2:
		return "دوم"
	case 3:
		return "سوم"
	case 4:
		return "چهارم"
	case 5:
		return "پنجم"
	}
	return "رتبهٔ " + intFa(int(rank))
}

// ── خوراک‌های مدیریتی ──
