from django.db import models


class Event(models.Model):
    event_code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=255)
    venue = models.CharField(max_length=255)
    category = models.CharField(max_length=100)
    date_time = models.DateTimeField()
    ticket_price = models.DecimalField(max_digits=10, decimal_places=2)
    seats_available = models.PositiveIntegerField()

    def __str__(self):
        return self.name
