from django.contrib.auth.views import LoginView, LogoutView
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()
router.register(r'trips', views.TripViewSet, basename='trip')

for name, vs in [('items', views.ItemViewSet), ('contacts', views.ContactViewSet), ('pages', views.PageViewSet)]:
    router.register(name, vs)

urlpatterns = [
    path('login/', LoginView.as_view(template_name='login.html'), name='login'),
    path('logout/', LogoutView.as_view(), name='logout'),
    # Custom API endpoints (must be before router to avoid conflicts)
    path('api/webhook/', views.webhook_config, name='webhook-config'),
    path('api/discord/send/', views.send_discord, name='discord-send'),
    path('api/trips/import/', views.import_trips, name='trips-import'),
    path('api/trips/export/', views.export_trips, name='trips-export'),

    # REST API (router-managed CRUD)
    path('api/', include(router.urls)),

    # Frontend
    path('', views.index, name='index'),
]
