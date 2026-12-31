from rest_framework import serializers
from markdown_it import MarkdownIt
from mdit_py_plugins.front_matter import front_matter_plugin
from mdit_py_plugins.tasklists import tasklists_plugin

from .models import Trip, WebhookConfig, Item, Contact, Page


class TripSerializer(serializers.ModelSerializer):
    """Serializer for Trip model — maps DB field names to the
    camelCase keys the frontend already uses."""

    type = serializers.CharField(source='trip_type')
    operator = serializers.CharField(required=False, allow_blank=True, default='')
    # Route — use SerializerMethodField for 'from'/'to' output,
    # and accept them via to_internal_value
    fromSt = serializers.CharField(source='from_station', required=False, allow_blank=True, default='')
    toSt = serializers.CharField(source='to_station', required=False, allow_blank=True, default='')
    # Dates
    dep = serializers.DateTimeField(source='departure')
    arr = serializers.DateTimeField(source='arrival', required=False, allow_null=True, default=None)
    # Details
    coachClass = serializers.CharField(source='coach_class', required=False, allow_blank=True, default='')
    pax = serializers.CharField(source='passengers', required=False, allow_blank=True, default='')
    ticket = serializers.CharField(source='ticket_number', required=False, allow_blank=True, default='')
    pnr = serializers.CharField(required=False, allow_blank=True, default='')
    fare = serializers.DecimalField(max_digits=10, decimal_places=2,
                                    required=False, allow_null=True, default=None)
    notes = serializers.CharField(required=False, allow_blank=True, default='')

    class Meta:
        model = Trip
        fields = [
            'id', 'type', 'operator',
            'fromSt', 'toSt',
            'dep', 'arr',
            'coachClass', 'pax',
            'ticket', 'pnr', 'fare', 'notes',
        ]

    def to_internal_value(self, data):
        """Accept 'from' / 'to' from the frontend and map them."""
        mutable = data.copy() if hasattr(data, 'copy') else dict(data)
        # Map frontend keys to model fields
        if 'from' in mutable:
            mutable['_from_city'] = mutable.pop('from')
        if 'to' in mutable:
            mutable['_to_city'] = mutable.pop('to')
        result = super().to_internal_value(mutable)
        # Inject from/to city after DRF validation
        if '_from_city' in mutable:
            result['from_city'] = mutable['_from_city']
        if '_to_city' in mutable:
            result['to_city'] = mutable['_to_city']
        return result

    def to_representation(self, instance):
        """Return 'from' / 'to' keys for the frontend."""
        rep = super().to_representation(instance)
        rep['from'] = instance.from_city
        rep['to'] = instance.to_city
        return rep

    def create(self, validated_data):
        return Trip.objects.create(**validated_data)

    def update(self, instance, validated_data):
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


class WebhookSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebhookConfig
        fields = ['id', 'url']


md = (MarkdownIt('gfm-like', {'html': False})  # raw HTML is escaped, so pasted files can't run scripts
      .use(front_matter_plugin).use(tasklists_plugin))


class ItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = Item
        fields = '__all__'


class ContactSerializer(serializers.ModelSerializer):
    class Meta:
        model = Contact
        fields = '__all__'


class PageSerializer(serializers.ModelSerializer):
    html = serializers.SerializerMethodField()

    class Meta:
        model = Page
        fields = '__all__'

    def get_html(self, obj):
        return md.render(obj.content)
