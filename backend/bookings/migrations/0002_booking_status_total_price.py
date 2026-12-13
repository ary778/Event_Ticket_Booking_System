from django.db import migrations, models


def backfill_booking_fields(apps, schema_editor):
    Booking = apps.get_model('bookings', 'Booking')
    for booking in Booking.objects.select_related('event').all().iterator():
        booking.total_price = booking.event.ticket_price * booking.tickets
        booking.status = 'cancelled' if booking.is_cancelled else 'confirmed'
        booking.save(update_fields=('total_price', 'status'))


def restore_cancelled_flag(apps, schema_editor):
    Booking = apps.get_model('bookings', 'Booking')
    for booking in Booking.objects.all().iterator():
        booking.is_cancelled = booking.status == 'cancelled'
        booking.save(update_fields=('is_cancelled',))


class Migration(migrations.Migration):

    dependencies = [
        ('bookings', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='booking',
            name='total_price',
            field=models.DecimalField(
                decimal_places=2,
                max_digits=20,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name='booking',
            name='status',
            field=models.CharField(
                choices=[('confirmed', 'Confirmed'), ('cancelled', 'Cancelled')],
                default='confirmed',
                max_length=10,
            ),
        ),
        migrations.RunPython(
            backfill_booking_fields,
            restore_cancelled_flag,
        ),
        migrations.RemoveField(
            model_name='booking',
            name='is_cancelled',
        ),
        migrations.AlterField(
            model_name='booking',
            name='total_price',
            field=models.DecimalField(decimal_places=2, max_digits=20),
        ),
    ]
