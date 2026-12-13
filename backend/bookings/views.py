from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from events.models import Event

from .models import Booking
from .serializers import BookingCreateSerializer, BookingSerializer


class BookEventView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, event_id):
        request_serializer = BookingCreateSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        tickets = request_serializer.validated_data['tickets']

        with transaction.atomic():
            event = get_object_or_404(
                Event.objects.select_for_update(),
                pk=event_id,
            )
            updated = Event.objects.filter(
                pk=event.pk,
                seats_available__gte=tickets,
            ).update(seats_available=F('seats_available') - tickets)
            if not updated:
                raise ValidationError(
                    {'tickets': 'Not enough seats are available.'}
                )

            booking = Booking.objects.create(
                user=request.user,
                event=event,
                tickets=tickets,
            )

        return Response(
            BookingSerializer(booking).data,
            status=status.HTTP_201_CREATED,
        )


class MyBookingsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        bookings = Booking.objects.filter(user=request.user)
        return Response(BookingSerializer(bookings, many=True).data)


class CancelBookingView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, booking_id):
        with transaction.atomic():
            booking = get_object_or_404(
                Booking.objects.select_for_update(),
                pk=booking_id,
            )
            if booking.user_id != request.user.id:
                raise PermissionDenied(
                    'You do not have permission to cancel this booking.'
                )

            if not booking.is_cancelled:
                event = Event.objects.select_for_update().get(pk=booking.event_id)
                Event.objects.filter(pk=event.pk).update(
                    seats_available=F('seats_available') + booking.tickets
                )
                booking.is_cancelled = True
                booking.save(update_fields=('is_cancelled',))

        return Response(
            BookingSerializer(booking).data,
            status=status.HTTP_200_OK,
        )
