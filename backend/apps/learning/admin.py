from django.contrib import admin

from .models import FSRSCard, FSRSReviewLog, PracticeAttempt, UserLessonProgress

admin.site.register(FSRSCard)
admin.site.register(FSRSReviewLog)
admin.site.register(PracticeAttempt)
admin.site.register(UserLessonProgress)
