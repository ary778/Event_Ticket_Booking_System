from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Event
from .permissions import IsAdminOrReadOnly, IsAdminUser
from .serializers import AddSeatsSerializer, EventSearchSerializer, EventSerializer


class EventListCreateView(generics.ListCreateAPIView):
    serializer_class = EventSerializer
    permission_classes = (IsAdminOrReadOnly,)

    def get_queryset(self):
        return Event.objects.filter(date_time__gte=timezone.now())


class EventSearchView(APIView):
    permission_classes = (AllowAny,)

    def get(self, request):
        search_serializer = EventSearchSerializer(data=request.query_params)
        search_serializer.is_valid(raise_exception=True)
        filters = search_serializer.validated_data

        events = Event.objects.all()
        if 'name' in filters:
            events = events.filter(name__icontains=filters['name'])
        if 'venue' in filters:
            events = events.filter(venue__icontains=filters['venue'])
        if 'category' in filters:
            events = events.filter(category__iexact=filters['category'])
        if 'start_date' in filters:
            events = events.filter(date_time__gte=filters['start_date'])
        if 'end_date' in filters:
            events = events.filter(date_time__lte=filters['end_date'])
        if 'min_price' in filters:
            events = events.filter(ticket_price__gte=filters['min_price'])
        if 'max_price' in filters:
            events = events.filter(ticket_price__lte=filters['max_price'])

        return Response(EventSerializer(events, many=True).data)


class EventDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Event.objects.all()
    serializer_class = EventSerializer
    lookup_url_kwarg = 'event_id'
    permission_classes = (IsAdminOrReadOnly,)


class AddSeatsView(APIView):
    permission_classes = (IsAdminUser,)

    def post(self, request, event_id):
        seats_serializer = AddSeatsSerializer(data=request.data)
        seats_serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            event = get_object_or_404(Event, pk=event_id)
            Event.objects.filter(pk=event.pk).update(
                seats_available=F('seats_available')
                + seats_serializer.validated_data['seats']
            )
            event.refresh_from_db()
        return Response(EventSerializer(event).data, status=status.HTTP_200_OK)
