from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from events.models import Event

from .models import Booking


def create_booking(user, event_id, tickets):
    with transaction.atomic():
        event = get_object_or_404(
            Event.objects.select_for_update(),
            pk=event_id,
        )
        if event.date_time <= timezone.now():
            raise ValidationError(
                {'event': 'This event has already started and cannot be booked.'}
            )

        updated = Event.objects.filter(
            pk=event.pk,
            seats_available__gte=tickets,
        ).update(seats_available=F('seats_available') - tickets)
        if not updated:
            raise ValidationError(
                {'tickets': 'Not enough seats are available.'}
            )

        return Booking.objects.create(
            user=user,
            event=event,
            tickets=tickets,
            total_price=event.ticket_price * tickets,
        )


def cancel_booking(booking_id, user):
    with transaction.atomic():
        booking = get_object_or_404(
            Booking.objects.select_for_update(),
            pk=booking_id,
        )
        if booking.user_id != user.id:
            raise PermissionDenied(
                'You do not have permission to cancel this booking.'
            )

        if booking.status == Booking.Status.CANCELLED:
            raise ValidationError(
                {'status': 'This booking has already been cancelled.'}
            )

        event = Event.objects.select_for_update().get(pk=booking.event_id)
        if event.date_time <= timezone.now():
            raise ValidationError(
                {'event': 'Bookings can only be cancelled before the event starts.'}
            )

        Event.objects.filter(pk=event.pk).update(
            seats_available=F('seats_available') + booking.tickets
        )
        booking.status = Booking.Status.CANCELLED
        booking.save(update_fields=('status',))
        return booking
