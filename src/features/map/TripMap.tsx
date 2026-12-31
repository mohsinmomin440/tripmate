import {
  Camera,
  GeoJSONSource,
  Layer,
  LogManager,
  Map,
  Marker,
  type LngLatBounds,
} from "@maplibre/maplibre-react-native";
import { StyleSheet, Text, View } from "react-native";
import { useTabBarSpace } from "../../components";
import { colors, fonts, sizes } from "../../theme";

const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

// Suppress cancelled tile request warnings when quickly switching tabs.
LogManager.setLogLevel("error");

export type Pin = {
  id: string;
  name: string;
  lng: number;
  lat: number;
  number?: number;
};

/** West, south, east, north. */
function boundsOf(pins: Pin[]): LngLatBounds {
  const lngs = pins.map((pin) => pin.lng);
  const lats = pins.map((pin) => pin.lat);
  return [
    Math.min(...lngs),
    Math.min(...lats),
    Math.max(...lngs),
    Math.max(...lats),
  ];
}

export function TripMap({
  pins,
  line,
  dashedLine = null,
  selectedId = null,
  fallbackCenter = null,
  onPress,
  onLongPress,
}: {
  pins: Pin[];
  line: GeoJSON.LineString | null;
  dashedLine?: GeoJSON.LineString | null;
  selectedId?: string | null;
  fallbackCenter?: { lat: number; lng: number } | null;
  onPress: (id: string) => void;
  onLongPress?: (coords: { lat: number; lng: number }) => void;
}) {
  // Room below for the stop card and the tab bar.
  const padding = {
    top: 104,
    right: 56,
    bottom: 200 + useTabBarSpace(),
    left: 56,
  };

  return (
    // Keep the map's own attribution button: OpenStreetMap's licence needs it.
    <Map
      style={styles.map}
      androidView="texture" // a surface leaves a black strip behind the tab bar
      mapStyle={STYLE_URL}
      attribution
      attributionPosition={{ top: 8, right: 8 }}
      logo={false}
      onLongPress={
        onLongPress
          ? (event) => {
              const [lng, lat] = event.nativeEvent.lngLat;
              onLongPress({ lat, lng });
            }
          : undefined
      }
    >
      {pins.length === 1 ? (
        <Camera center={[pins[0].lng, pins[0].lat]} zoom={13} />
      ) : pins.length > 1 ? (
        <Camera bounds={boundsOf(pins)} padding={padding} />
      ) : fallbackCenter ? (
        <Camera center={[fallbackCenter.lng, fallbackCenter.lat]} zoom={11} />
      ) : null}

      {line ? (
        <GeoJSONSource id="route" data={line}>
          <Layer
            id="route-casing"
            type="line"
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{ "line-color": colors.surface, "line-width": 9 }}
          />
          <Layer
            id="route-line"
            type="line"
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{ "line-color": colors.board, "line-width": 5 }}
          />
        </GeoJSONSource>
      ) : null}

      {!line && dashedLine ? (
        <GeoJSONSource id="route-dashed" data={dashedLine}>
          <Layer
            id="route-dashed-line"
            type="line"
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": colors.muted,
              "line-width": 4,
              "line-dasharray": [2, 2],
            }}
          />
        </GeoJSONSource>
      ) : null}

      {pins.map((pin, index) => {
        const num = pin.number ?? index + 1;
        const selected = pin.id === selectedId;
        return (
          <Marker
            key={pin.id}
            id={pin.id}
            lngLat={[pin.lng, pin.lat]}
            onPress={() => onPress(pin.id)}
          >
            <View
              style={[styles.pin, selected && styles.pinSelected]}
              accessibilityLabel={`${num}. ${pin.name}`}
            >
              <Text style={[styles.number, selected && styles.numberSelected]}>
                {num}
              </Text>
            </View>
          </Marker>
        );
      })}
    </Map>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  pin: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.onAccent,
    backgroundColor: colors.boardDeep,
    alignItems: "center",
    justifyContent: "center",
  },
  pinSelected: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
    borderColor: colors.ink,
    backgroundColor: colors.marigold,
  },
  number: {
    color: colors.marigold,
    fontFamily: fonts.heavy,
    fontSize: sizes.sm,
  },
  numberSelected: {
    color: colors.ink,
  },
});
