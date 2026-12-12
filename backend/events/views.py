from django.db.models import F
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Event
from .serializers import AddSeatsSerializer, EventSerializer


class EventListCreateView(generics.ListCreateAPIView):
    queryset = Event.objects.all()
    serializer_class = EventSerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return (IsAdminUser(),)
        return (AllowAny(),)


class EventDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Event.objects.all()
    serializer_class = EventSerializer
    lookup_url_kwarg = 'event_id'

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH', 'DELETE'):
            return (IsAdminUser(),)
        return (AllowAny(),)


class AddSeatsView(APIView):
    permission_classes = (IsAdminUser,)

    def post(self, request, event_id):
        event = get_object_or_404(Event, pk=event_id)
        seats_serializer = AddSeatsSerializer(data=request.data)
        seats_serializer.is_valid(raise_exception=True)

        Event.objects.filter(pk=event.pk).update(
            seats_available=F('seats_available') + seats_serializer.validated_data['seats']
        )
        event.refresh_from_db()
        return Response(EventSerializer(event).data, status=status.HTTP_200_OK)
