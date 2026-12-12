from django.contrib import admin

from .models import HandSample, LanguagePack, Lesson, LessonSign, MLModelBundle, Sign, SignMediaAsset, Unit

admin.site.register(LanguagePack)
admin.site.register(MLModelBundle)
admin.site.register(Unit)
admin.site.register(Lesson)
admin.site.register(LessonSign)
admin.site.register(SignMediaAsset)


@admin.register(Sign)
class SignAdmin(admin.ModelAdmin):
    list_display = ("sign_id", "language_pack", "gloss_en", "gloss_bn", "category", "is_published")
    list_filter = ("language_pack", "category", "handedness_type", "is_published")
    search_fields = ("sign_id", "gloss_en", "gloss_bn", "transliteration")


@admin.register(HandSample)
class HandSampleAdmin(admin.ModelAdmin):
    """Newest first, so a wrongly labelled capture is easy to select and delete."""

    list_display = ("id", "sign", "source", "created_at")
    list_filter = ("source", "created_at", "sign")
    list_select_related = ("sign",)
