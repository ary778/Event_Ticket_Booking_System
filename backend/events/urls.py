from django.urls import path

from .views import AddSeatsView, EventDetailView, EventListCreateView


urlpatterns = [
    path('', EventListCreateView.as_view(), name='event-list'),
    path('<int:event_id>/', EventDetailView.as_view(), name='event-detail'),
    path('<int:event_id>/add-seats/', AddSeatsView.as_view(), name='event-add-seats'),
]
