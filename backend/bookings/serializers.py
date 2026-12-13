from rest_framework import serializers

from .models import Booking


class TicketCountField(serializers.Field):
    default_error_messages = {
        'invalid': 'A positive integer ticket count is required.',
    }

    def to_internal_value(self, data):
        if type(data) is not int or data < 1:
            self.fail('invalid')
        return data

    def to_representation(self, value):
        return value


class BookingCreateSerializer(serializers.Serializer):
    tickets = TicketCountField()


class BookingSerializer(serializers.ModelSerializer):
    class Meta:
        model = Booking
        fields = ('id', 'event', 'tickets', 'total_price', 'status', 'created_at')
        read_only_fields = fields
