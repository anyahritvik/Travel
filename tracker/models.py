from django.db import models


class Trip(models.Model):
    """A travel booking — bus, train, or flight."""

    TYPE_CHOICES = [
        ('bus', 'Bus'),
        ('train', 'Train'),
        ('flight', 'Flight'),
    ]

    trip_type = models.CharField(max_length=10, choices=TYPE_CHOICES, default='bus')
    operator = models.CharField(max_length=200, blank=True, default='')
    from_city = models.CharField(max_length=200)
    from_station = models.CharField(max_length=300, blank=True, default='')
    to_city = models.CharField(max_length=200)
    to_station = models.CharField(max_length=300, blank=True, default='')
    departure = models.DateTimeField()
    arrival = models.DateTimeField(null=True, blank=True)
    coach_class = models.CharField(max_length=300, blank=True, default='')
    passengers = models.TextField(blank=True, default='',
                                  help_text='Comma-separated "Name: Seat" pairs')
    ticket_number = models.CharField(max_length=100, blank=True, default='')
    pnr = models.CharField(max_length=100, blank=True, default='')
    fare = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['departure']

    def __str__(self):
        return f"{self.from_city} → {self.to_city} ({self.get_trip_type_display()}) – {self.departure:%d %b %Y}"


class WebhookConfig(models.Model):
    """Stores the Discord webhook URL (singleton-ish — one per user session)."""

    url = models.URLField(max_length=500)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Webhook: {self.url[:50]}…"


class Item(models.Model):
    """A row in the packing, to-do, gadget or medicine list."""
    KINDS = [(k, k.title()) for k in ('packing', 'todo', 'gadget', 'medicine')]
    kind = models.CharField(max_length=10, choices=KINDS)
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=100, blank=True)
    quantity = models.PositiveIntegerField(default=1)
    details = models.CharField(max_length=300, blank=True)
    due = models.DateField(null=True, blank=True)
    done = models.BooleanField(default=False)

    class Meta:
        ordering = ['category', 'id']


class Contact(models.Model):
    name = models.CharField(max_length=200)
    role = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=50, blank=True)
    email = models.EmailField(blank=True)
    notes = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ['name']


class Page(models.Model):
    """A custom section written in Markdown."""
    title = models.CharField(max_length=200)
    content = models.TextField(blank=True)

    class Meta:
        ordering = ['id']
