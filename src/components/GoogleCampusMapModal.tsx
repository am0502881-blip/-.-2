import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Car,
  Compass,
  ExternalLink,
  Footprints,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Star,
  TrainFront,
  X,
} from 'lucide-react';

const ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

const QUICK_SEARCH_CHIPS = [
  'كلية التربية جامعة دمنهور',
  'جامعة دمنهور',
  'جامعة الأزهر فرع دمنهور',
  'كلية التربية جامعة الأزهر القاهرة',
  'مجمع دمنهور الثقافي',
] as const;

type TravelModeChoice = 'DRIVING' | 'WALKING' | 'TRANSIT';

interface DiscoveredPlace {
  id: string;
  name: string;
  address: string;
  location: google.maps.LatLngLiteral;
  rating?: number | null;
  ratingCount?: number | null;
  googleMapsURI?: string | null;
  viewport?: google.maps.LatLngBounds | null;
}

interface RouteSummary {
  distanceText: string;
  durationText: string;
}

function isQuotaExhaustedError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object' && err !== null
      ? JSON.stringify(err)
      : String(err);
  const upper = raw.toUpperCase();
  return (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('QUOTA') ||
    upper.includes('429')
  );
}

function notifyQuotaExceeded() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function formatDistanceFallback(meters?: number | null): string {
  if (!meters || !Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} م`;
  return `${(meters / 1000).toFixed(1)} كم`;
}

function formatDurationFallback(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins} دقيقة`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} ساعة و ${rem} دقيقة` : `${hrs} ساعة`;
}

interface AdvancedMarkerWithRefProps {
  position: google.maps.LatLngLiteral;
  title?: string;
  selected?: boolean;
  onMarkerClick: (marker: google.maps.marker.AdvancedMarkerElement) => void;
}

const AdvancedMarkerWithRef: React.FC<AdvancedMarkerWithRefProps> = ({
  position,
  title,
  selected = false,
  onMarkerClick,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      position={position}
      title={title}
      zIndex={selected ? 1000 : 10}
      onClick={() => {
        if (marker) {
          onMarkerClick(marker);
        }
      }}
    >
      <Pin
        background={selected ? '#C89B3C' : '#0A192F'}
        borderColor={selected ? '#0A192F' : '#D4AF37'}
        glyphColor={selected ? '#0A192F' : '#FFFFFF'}
      />
    </AdvancedMarker>
  );
};

interface RouteRendererProps {
  origin: google.maps.LatLngLiteral | null;
  destination: google.maps.LatLngLiteral | null;
  travelMode: TravelModeChoice;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteError: (msg: string | null) => void;
  onLoadingChange: (loading: boolean) => void;
}

const RouteRenderer: React.FC<RouteRendererProps> = ({
  origin,
  destination,
  travelMode,
  onRouteComputed,
  onRouteError,
  onLoadingChange,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  useEffect(() => {
    if (!origin || !destination) {
      onRouteComputed(null);
      onRouteError(null);
      return;
    }
    if (!routesLib || !map) return;

    let cancelled = false;
    let activePolylines: google.maps.Polyline[] = [];

    onLoadingChange(true);
    onRouteError(null);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin,
      destination,
      travelMode,
      fields: [
        'path',
        'viewport',
        'distanceMeters',
        'durationMillis',
        'localizedValues',
      ],
      language: 'ar',
      region: 'EG',
      internalUsageAttributionIds: [ATTRIBUTION_ID],
    };

    routesLib.Route.computeRoutes(request)
      .then((res) => {
        if (cancelled) return;
        const firstRoute = res.routes?.[0];
        if (!firstRoute) {
          onRouteComputed(null);
          onRouteError('لم يتم العثور على مسار متاح عبر هذه الوسيلة.');
          return;
        }

        const polylines = firstRoute.createPolylines({
          polylineOptions: {
            strokeColor: '#0A192F',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          },
        });
        for (const p of polylines) {
          p.setMap(map);
        }
        activePolylines = polylines;

        if (firstRoute.viewport) {
          map.fitBounds(firstRoute.viewport);
        }

        onRouteComputed({
          distanceText:
            firstRoute.localizedValues?.distance ||
            formatDistanceFallback(firstRoute.distanceMeters),
          durationText:
            firstRoute.localizedValues?.duration ||
            formatDurationFallback(firstRoute.durationMillis),
        });
      })
      .catch((err) => {
        if (cancelled) return;
        if (isQuotaExhaustedError(err)) {
          notifyQuotaExceeded();
        }
        onRouteComputed(null);
        onRouteError('تعذر حساب المسار حالياً. تحقق من الشبكة أو جرب وسيلة أخرى.');
      })
      .finally(() => {
        if (!cancelled) {
          onLoadingChange(false);
        }
      });

    return () => {
      cancelled = true;
      for (const p of activePolylines) {
        p.setMap(null);
      }
      activePolylines = [];
    };
  }, [
    routesLib,
    map,
    origin,
    destination,
    travelMode,
    onRouteComputed,
    onRouteError,
    onLoadingChange,
  ]);

  return null;
};

interface MapWorkspaceProps {
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MapWorkspace: React.FC<MapWorkspaceProps> = ({ notify }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [searchingPlaces, setSearchingPlaces] = useState(false);

  const [places, setPlaces] = useState<DiscoveredPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<DiscoveredPlace | null>(null);
  const [selectedMarker, setSelectedMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const [userOrigin, setUserOrigin] = useState<google.maps.LatLngLiteral | null>(
    null
  );
  const [locatingUser, setLocatingUser] = useState(false);
  const [travelMode, setTravelMode] = useState<TravelModeChoice>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [computingRoute, setComputingRoute] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const initialSearchDoneRef = useRef(false);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  const toDiscoveredPlace = (
    p: google.maps.places.Place
  ): DiscoveredPlace | null => {
    const loc = p.location;
    if (!loc) return null;
    const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
    const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      id: p.id || `${lat},${lng}`,
      name: p.displayName || 'موقع جامعي / دراسي',
      address: p.formattedAddress || '',
      location: { lat, lng },
      rating: p.rating,
      ratingCount: p.userRatingCount,
      googleMapsURI: p.googleMapsURI,
      viewport: p.viewport,
    };
  };

  const runTextSearch = useCallback(
    async (queryText: string) => {
      const clean = queryText.trim();
      if (!clean || !placesLib) return;

      setSearchingPlaces(true);
      setSearchError(null);
      setSuggestions([]);
      try {
        const res = await placesLib.Place.searchByText({
          textQuery: clean,
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'viewport',
            'rating',
            'userRatingCount',
            'googleMapsURI',
          ],
          language: 'ar',
          region: 'EG',
          maxResultCount: 6,
          internalUsageAttributionIds: [ATTRIBUTION_ID],
        });

        const mapped = (res.places || [])
          .map(toDiscoveredPlace)
          .filter((item): item is DiscoveredPlace => Boolean(item));

        setPlaces(mapped);
        if (mapped.length === 0) {
          setSelectedPlace(null);
          setSelectedMarker(null);
          setSearchError('لم يتم العثور على نتائج مطابقة في خرائط Google.');
          return;
        }

        const primary = mapped[0];
        setSelectedPlace(primary);
        setSelectedMarker(null);

        if (map) {
          if (mapped.length === 1 && primary.viewport) {
            map.fitBounds(primary.viewport);
          } else {
            const bounds = new google.maps.LatLngBounds();
            for (const item of mapped) {
              bounds.extend(item.location);
            }
            map.fitBounds(bounds);
          }
        }
      } catch (err) {
        if (isQuotaExhaustedError(err)) {
          notifyQuotaExceeded();
        }
        setSearchError('تعذر تنفيذ البحث عبر خرائط Google في الوقت الحالي.');
      } finally {
        setSearchingPlaces(false);
      }
    },
    [placesLib, map]
  );

  // Initial live Places API (New) lookup once places library loads (zero hardcoded coordinates)
  useEffect(() => {
    if (!placesLib || initialSearchDoneRef.current) return;
    initialSearchDoneRef.current = true;
    void runTextSearch('كلية التربية جامعة دمنهور');
  }, [placesLib, runTextSearch]);

  // AutocompleteSuggestion debounced listener with AutocompleteSessionToken
  useEffect(() => {
    if (!placesLib) return;
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }
      setLoadingSuggestions(true);

      placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        language: 'ar',
        region: 'EG',
      })
        .then((res) => {
          if (!active) return;
          setSuggestions(res.suggestions || []);
        })
        .catch((err) => {
          if (!active) return;
          if (isQuotaExhaustedError(err)) {
            notifyQuotaExceeded();
          }
          setSuggestions([]);
        })
        .finally(() => {
          if (active) setLoadingSuggestions(false);
        });
    }, 280);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [placesLib, searchInput]);

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!suggestion.placePrediction) return;
    setSearchError(null);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
          'rating',
          'userRatingCount',
          'googleMapsURI',
        ],
      });
      resetSession();

      const discovered = toDiscoveredPlace(place);
      if (!discovered) {
        setSearchError('لم تتوفر إحداثيات لهذا الموقع.');
        return;
      }

      setSearchInput(discovered.name);
      setPlaces((prev) => {
        const exists = prev.some((p) => p.id === discovered.id);
        return exists ? prev : [discovered, ...prev.slice(0, 5)];
      });
      setSelectedPlace(discovered);
      setSelectedMarker(null);

      if (map) {
        if (discovered.viewport) {
          map.fitBounds(discovered.viewport);
        } else {
          map.panTo(discovered.location);
          map.setZoom(15);
        }
      }
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        notifyQuotaExceeded();
      }
      setSearchError('تعذر جلب تفاصيل المكان المختار.');
    }
  };

  // Explicit opt-in end-user browser geolocation on button click
  const handleLocateUser = () => {
    if (!navigator.geolocation) {
      notify?.('error', 'المتصفح الحالي لا يدعم خدمة تحديد الموقع.');
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserOrigin({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocatingUser(false);
        notify?.('success', 'تم تحديد موقعك الحالي لرسم خط السير إلى الكلية.');
      },
      () => {
        setLocatingUser(false);
        notify?.('error', 'تعذر الحصول على موقعك الحالي. تأكد من السماح بإذن الموقع في المتصفح.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Search & Preset Query Bar */}
      <div className="space-y-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runTextSearch(searchInput);
          }}
          className="relative flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="ابحث عن كلية أو فرع جامعة (مثال: كلية التربية دمنهور، الأزهر...)"
              className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0A192F] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#C89B3C]"
            />

            {(suggestions.length > 0 || loadingSuggestions) && (
              <div className="absolute right-0 left-0 top-11 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {loadingSuggestions && (
                  <p className="px-3 py-2 text-[11px] text-slate-500">
                    جاري البحث في خرائط Google...
                  </p>
                )}
                {suggestions.map((sug, idx) => (
                  <button
                    key={sug.placePrediction?.placeId || idx}
                    type="button"
                    onClick={() => void handleSelectSuggestion(sug)}
                    className="w-full text-right px-3 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                    <span className="truncate text-slate-800 dark:text-slate-100">
                      {sug.placePrediction?.text.text}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={searchingPlaces || !searchInput.trim()}
            className="h-10 px-4 rounded-xl bg-[#0A192F] hover:bg-[#112645] text-white border border-[#C89B3C]/50 text-xs font-bold disabled:opacity-60 shrink-0"
          >
            {searchingPlaces ? 'جاري البحث...' : 'بحث على الخريطة'}
          </button>
        </form>

        {/* Quick Live Query Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            بحث سريع:
          </span>
          {QUICK_SEARCH_CHIPS.map((query) => (
            <button
              key={query}
              type="button"
              onClick={() => {
                setSearchInput(query);
                void runTextSearch(query);
              }}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0A192F] hover:border-[#C89B3C] text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              {query}
            </button>
          ))}
        </div>
      </div>

      {searchError && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          {searchError}
        </div>
      )}

      {/* Map + Results Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Explicit CSS height container (CF2) */}
        <div className="lg:col-span-8 w-full h-[360px] sm:h-[440px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 relative">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: 30.8, lng: 30.0 }}
            defaultZoom={7}
            gestureHandling="greedy"
            internalUsageAttributionIds={[ATTRIBUTION_ID]}
            style={{ width: '100%', height: '100%' }}
          >
            {places.map((p) => (
              <AdvancedMarkerWithRef
                key={p.id}
                position={p.location}
                title={p.name}
                selected={selectedPlace?.id === p.id}
                onMarkerClick={(marker) => {
                  setSelectedPlace(p);
                  setSelectedMarker(marker);
                }}
              />
            ))}

            {userOrigin && (
              <AdvancedMarker position={userOrigin} title="موقعي الحالي" zIndex={900}>
                <Pin
                  background="#10B981"
                  borderColor="#065F46"
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>
            )}

            {selectedPlace && selectedMarker && (
              <InfoWindow
                anchor={selectedMarker}
                pixelOffset={[0, -2]}
                onCloseClick={() => setSelectedMarker(null)}
              >
                <div className="max-w-[230px] text-right space-y-1 p-0.5 text-slate-900">
                  <p className="font-bold text-xs">{selectedPlace.name}</p>
                  {selectedPlace.address && (
                    <p className="text-[11px] text-slate-600">
                      {selectedPlace.address}
                    </p>
                  )}
                  {selectedPlace.googleMapsURI && (
                    <a
                      href={selectedPlace.googleMapsURI}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 underline pt-0.5"
                    >
                      <span>فتح في خرائط Google</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </InfoWindow>
            )}

            <RouteRenderer
              origin={userOrigin}
              destination={selectedPlace?.location || null}
              travelMode={travelMode}
              onRouteComputed={setRouteSummary}
              onRouteError={setRouteError}
              onLoadingChange={setComputingRoute}
            />
          </GoogleMap>
        </div>

        {/* Sidebar: Selected Campus & Directions Controls */}
        <div className="lg:col-span-4 flex flex-col gap-3 max-h-[440px] overflow-y-auto">
          {/* Route Planner Card */}
          <div className="rounded-xl border border-[#C89B3C]/40 bg-slate-50 dark:bg-[#0A192F] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]">
                <Navigation className="w-4 h-4" />
                <span>الاتجاهات والمسار</span>
              </span>
              {userOrigin && (
                <button
                  type="button"
                  onClick={() => {
                    setUserOrigin(null);
                    setRouteSummary(null);
                  }}
                  className="text-[11px] text-red-600 dark:text-red-400 underline"
                >
                  إلغاء الموقع
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={locatingUser}
              onClick={handleLocateUser}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A192F] hover:bg-[#112645] text-white border border-[#C89B3C]/50 py-2 px-3 text-xs font-bold disabled:opacity-60"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>
                {locatingUser
                  ? 'جاري تحديد موقعك...'
                  : userOrigin
                  ? 'تحديث موقعي الحالي للاتجاهات'
                  : 'استخدام موقعي الحالي كنقطة انطلاق'}
              </span>
            </button>

            {userOrigin && (
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'DRIVING', label: 'سيارة', icon: Car },
                    { id: 'WALKING', label: 'مشي', icon: Footprints },
                    { id: 'TRANSIT', label: 'مواصلات', icon: TrainFront },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTravelMode(m.id)}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg border text-[11px] font-semibold ${
                      travelMode === m.id
                        ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <m.icon className="w-3.5 h-3.5" />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            )}

            {computingRoute && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                جاري حساب المسافة والزمن المتوقع...
              </p>
            )}

            {routeSummary && selectedPlace && (
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-2.5 text-xs space-y-1">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">
                  إلى: {selectedPlace.name}
                </p>
                <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-300">
                  <span>المسافة: {routeSummary.distanceText}</span>
                  <span>المدة: {routeSummary.durationText}</span>
                </div>
              </div>
            )}

            {routeError && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                {routeError}
              </p>
            )}
          </div>

          {/* Search Results List */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              المواقع المكتشفة ({places.length})
            </p>
            {places.map((p) => {
              const active = selectedPlace?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedPlace(p);
                    setSelectedMarker(null);
                    if (map) {
                      if (p.viewport) {
                        map.fitBounds(p.viewport);
                      } else {
                        map.panTo(p.location);
                        map.setZoom(15);
                      }
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedPlace(p);
                    }
                  }}
                  className={`rounded-xl border p-3 cursor-pointer transition-colors space-y-1.5 ${
                    active
                      ? 'border-[#C89B3C] bg-[#C89B3C]/10'
                      : 'border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {p.name}
                    </p>
                    {typeof p.rating === 'number' && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                        <Star className="w-3 h-3 fill-current" />
                        <span>{p.rating.toFixed(1)}</span>
                      </span>
                    )}
                  </div>
                  {p.address && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {p.address}
                    </p>
                  )}
                  {p.googleMapsURI && (
                    <a
                      href={p.googleMapsURI}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>فتح الموقع في خرائط Google</span>
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface GoogleCampusMapModalProps {
  open: boolean;
  onClose: () => void;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const GoogleCampusMapModal: React.FC<GoogleCampusMapModalProps> = ({
  open,
  onClose,
  notify,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="خريطة الكليات والفروع التفاعلية"
    >
      <div className="w-full max-w-5xl rounded-2xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-[#0A192F] text-white px-5 py-4 border-b border-[#C89B3C]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#C89B3C]/20 border border-[#C89B3C]/50 flex items-center justify-center text-[#D4AF37] shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg truncate">
                خريطة الكليات والجامعات التفاعلية — Google Maps
              </h2>
              <p className="text-xs text-slate-300 truncate">
                ابحث عن مواقع جامعة دمنهور وفروع جامعة الأزهر والكليات المصرية واحسب خط السير بالسيارة أو المواصلات
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            aria-label="إغلاق الخريطة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {!GOOGLE_MAPS_API_KEY ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-6 text-center text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              لم يتم تفعيل مفتاح خرائط Google في بيئة التشغيل بعد. يرجى تفعيل الإعداد أو إعادة تشغيل الخادم بعد التهيئة.
            </div>
          ) : (
            <APIProvider
              apiKey={GOOGLE_MAPS_API_KEY}
              libraries={['places', 'marker', 'routes']}
              language="ar"
              region="EG"
            >
              <MapWorkspace notify={notify} />
            </APIProvider>
          )}
        </div>
      </div>
    </div>
  );
};
