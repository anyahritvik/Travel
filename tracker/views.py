import json
import os
import requests as http_client

from django.shortcuts import render
from django.utils.timezone import localtime
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import viewsets, status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import Trip, WebhookConfig, Item, Contact, Page
from .serializers import TripSerializer, ItemSerializer, ContactSerializer, PageSerializer


# ── Frontend view ────────────────────────────────────────
@ensure_csrf_cookie
def index(request):
    """Serve the single-page travel tracker frontend."""
    return render(request, 'index.html')


# ── Trip CRUD API ────────────────────────────────────────
class TripViewSet(viewsets.ModelViewSet):
    """
    Full CRUD ViewSet for trips.

    GET    /api/trips/        → list all trips
    POST   /api/trips/        → create a trip
    GET    /api/trips/<id>/   → retrieve one trip
    PUT    /api/trips/<id>/   → full update
    PATCH  /api/trips/<id>/   → partial update
    DELETE /api/trips/<id>/   → delete a trip
    """
    queryset = Trip.objects.all()
    serializer_class = TripSerializer


class ItemViewSet(viewsets.ModelViewSet):
    queryset = Item.objects.all()
    serializer_class = ItemSerializer


class ContactViewSet(viewsets.ModelViewSet):
    queryset = Contact.objects.all()
    serializer_class = ContactSerializer


class PageViewSet(viewsets.ModelViewSet):
    queryset = Page.objects.all()
    serializer_class = PageSerializer


def webhook_url():
    """URL saved in the app, otherwise the DISCORD_WEBHOOK_URL variable."""
    wh = WebhookConfig.objects.first()
    return wh.url if wh else os.getenv('DISCORD_WEBHOOK_URL', '').strip()


# ── Webhook API ──────────────────────────────────────────
@api_view(['GET', 'POST'])
def webhook_config(request):
    """
    GET  → return the stored webhook URL (or empty string).
    POST → save / update the webhook URL.
    """
    if request.method == 'GET':
        return Response({'url': webhook_url()})

    url = request.data.get('url', '').strip()
    if url and not url.startswith(('https://discord.com/api/webhooks/', 'https://discordapp.com/api/webhooks/')):
        return Response({'error': 'Not a Discord webhook URL'}, status=status.HTTP_400_BAD_REQUEST)
    if url:
        wh, _ = WebhookConfig.objects.update_or_create(
            id=1, defaults={'url': url}
        )
        return Response({'url': wh.url, 'message': 'Webhook saved'})
    else:
        WebhookConfig.objects.all().delete()
        return Response({'url': webhook_url(), 'message': 'Webhook cleared'})


# ── Discord send (proxy to avoid CORS) ──────────────────
@api_view(['POST'])
def send_discord(request):
    """
    Proxy endpoint that sends a Discord webhook embed
    from the server side, avoiding browser CORS issues.
    Expects JSON body: { trip_id: <int> }
    """
    trip_id = request.data.get('trip_id')
    if not trip_id:
        return Response({'error': 'trip_id required'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        trip = Trip.objects.get(pk=trip_id)
    except Trip.DoesNotExist:
        return Response({'error': 'Trip not found'}, status=status.HTTP_404_NOT_FOUND)

    url = webhook_url()
    if not url:
        return Response({'error': 'No webhook configured'}, status=status.HTTP_400_BAD_REQUEST)

    # Map type to colour
    colour_map = {'bus': 0xe8553e, 'train': 0x3b8cf8, 'flight': 0x2ec48a}
    emoji_map = {'bus': '\U0001f68c', 'train': '\U0001f686', 'flight': '\u2708\ufe0f'}

    trip.departure = localtime(trip.departure)
    trip.arrival = trip.arrival and localtime(trip.arrival)
    dep_str = trip.departure.strftime('%a, %d %b %Y')
    dep_time = trip.departure.strftime('%I:%M %p')

    fields = [
        {'name': 'From', 'value': f"{trip.from_city}\n{trip.from_station}" if trip.from_station else trip.from_city, 'inline': True},
        {'name': 'To', 'value': f"{trip.to_city}\n{trip.to_station}" if trip.to_station else trip.to_city, 'inline': True},
        {'name': 'Departure', 'value': f"{dep_str}\n{dep_time}", 'inline': True},
    ]
    if trip.arrival:
        arr_str = trip.arrival.strftime('%a, %d %b %Y')
        arr_time = trip.arrival.strftime('%I:%M %p')
        fields.append({'name': 'Arrival', 'value': f"{arr_str}\n{arr_time}", 'inline': True})
    if trip.operator:
        fields.append({'name': 'Operator', 'value': trip.operator, 'inline': True})
    if trip.coach_class:
        fields.append({'name': 'Class', 'value': trip.coach_class, 'inline': True})
    if trip.passengers:
        fields.append({'name': 'Passengers', 'value': trip.passengers, 'inline': False})
    if trip.ticket_number:
        fields.append({'name': 'Ticket #', 'value': trip.ticket_number, 'inline': True})
    if trip.pnr:
        fields.append({'name': 'PNR', 'value': trip.pnr, 'inline': True})
    if trip.fare:
        fields.append({'name': 'Fare', 'value': f"Rs. {trip.fare:,.2f}", 'inline': True})

    embed = {
        'title': f"{emoji_map.get(trip.trip_type, '')} {trip.from_city} to {trip.to_city}",
        'color': colour_map.get(trip.trip_type, 0x6c63ff),
        'fields': fields,
        'footer': {'text': 'Trip Tracker'},
    }

    payload = {'username': 'Trip Tracker', 'embeds': [embed]}

    try:
        resp = http_client.post(
            url,
            json=payload,
            headers={'Content-Type': 'application/json'},
            timeout=10,
        )
        # Discord returns 204 on success
        if resp.status_code in (200, 204):
            return Response({'message': 'Sent!', 'status': resp.status_code})
        else:
            return Response(
                {'error': f"Discord returned {resp.status_code}: {resp.text}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )
    except http_client.exceptions.RequestException as e:
        return Response({'error': str(e)}, status=status.HTTP_502_BAD_GATEWAY)


# ── Bulk import/export ───────────────────────────────────
@api_view(['POST'])
def import_trips(request):
    """
    Bulk-import trips from a JSON array.
    Expects: { "trips": [ { ... }, ... ] }
    """
    trips_data = request.data.get('trips', [])
    if not isinstance(trips_data, list):
        return Response({'error': 'Expected a list of trips'}, status=status.HTTP_400_BAD_REQUEST)

    created = []
    for td in trips_data:
        serializer = TripSerializer(data=td)
        if serializer.is_valid():
            trip = serializer.save()
            created.append(TripSerializer(trip).data)

    return Response({'imported': len(created), 'trips': created}, status=status.HTTP_201_CREATED)


@api_view(['GET'])
def export_trips(request):
    """Export all trips as JSON."""
    trips = Trip.objects.all()
    serializer = TripSerializer(trips, many=True)
    return Response(serializer.data)
