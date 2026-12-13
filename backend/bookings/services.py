from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import PermissionDenied, ValidationError

from events.models import Event

from .models import Booking


def create_booking(user, event_id, tickets):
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

        return Booking.objects.create(
            user=user,
            event=event,
            tickets=tickets,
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

        if not booking.is_cancelled:
            Event.objects.select_for_update().get(pk=booking.event_id)
            Event.objects.filter(pk=booking.event_id).update(
                seats_available=F('seats_available') + booking.tickets
            )
            booking.is_cancelled = True
            booking.save(update_fields=('is_cancelled',))

        return booking
