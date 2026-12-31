from django.contrib import admin
from .models import Trip, WebhookConfig


@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = ('from_city', 'to_city', 'trip_type', 'departure', 'operator', 'fare')
    list_filter = ('trip_type', 'departure')
    search_fields = ('from_city', 'to_city', 'operator', 'pnr', 'ticket_number')
    ordering = ('-departure',)


@admin.register(WebhookConfig)
class WebhookConfigAdmin(admin.ModelAdmin):
    list_display = ('url', 'updated_at')
