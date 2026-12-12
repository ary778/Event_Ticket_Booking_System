from rest_framework import serializers

from .models import Event


class EventSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = (
            'id',
            'event_code',
            'name',
            'venue',
            'category',
            'date_time',
            'ticket_price',
            'seats_available',
        )
        read_only_fields = ('id',)


class AddSeatsSerializer(serializers.Serializer):
    seats = serializers.IntegerField(min_value=1)
