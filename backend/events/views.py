from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Event
from .permissions import IsAdminOrReadOnly, IsAdminUser
from .serializers import AddSeatsSerializer, EventSerializer


class EventListCreateView(generics.ListCreateAPIView):
    queryset = Event.objects.all()
    serializer_class = EventSerializer
    permission_classes = (IsAdminOrReadOnly,)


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
