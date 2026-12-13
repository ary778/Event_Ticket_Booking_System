from django.urls import path

from bookings.views import BookEventView

from .views import (
    AddSeatsView,
    EventDetailView,
    EventListCreateView,
    EventSearchView,
)


urlpatterns = [
    path('', EventListCreateView.as_view(), name='event-list'),
    path('search/', EventSearchView.as_view(), name='event-search'),
    path('<int:event_id>/book/', BookEventView.as_view(), name='event-book'),
    path('<int:event_id>/', EventDetailView.as_view(), name='event-detail'),
    path('<int:event_id>/add-seats/', AddSeatsView.as_view(), name='event-add-seats'),
]
