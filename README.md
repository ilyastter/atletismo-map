# Atletismo Map

Mapa independiente de competiciones de Andalucía. Busca por código postal o localidad, elige un radio y abre la ficha oficial de la prueba. El botón Compartir conserva los filtros salvo el GPS y su radio.

## Desarrollo

Desde la raíz, con Python 3.9+ y Node 22.13+:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

Abre http://127.0.0.1:8765/ en el navegador. El mapa requiere conexión. Para geolocalización se necesita localhost o HTTPS. No se requieren claves ni dependencias de Python.

```sh
python3 scripts/build.py
python3 -m unittest discover -s tests
node --test tests/*.mjs
```

El primer comando descarga el Excel del año en curso del [calendario FAA](https://atletismofaa.es/campeonatos). También acepta una ruta a un XLSX local. El lector está adaptado a la primera hoja y cabeceras actuales. Se excluyen filas sin provincia andaluza. La comprobación de volumen compara con la copia del repositorio. Revisa las localidades pendientes al renovar el calendario.

## Publicación

En GitHub Pages selecciona GitHub Actions como origen. El workflow publica public/ al recibir cambios en main, manualmente o cada día a las 06:17 UTC. Si la actualización o pruebas fallan, la última publicación permanece disponible. El workflow no hace commits. Vigila los errores y la posible desactivación de tareas programadas por inactividad. Para otros alojamientos estáticos sirve solo public/ y programa la actualización por separado.

## Fuentes y precisión

- [FAA](https://atletismofaa.es/campeonatos) aporta fechas, provincia, localidad, instalación, modalidad, nivel y, en ocasiones, estado. Las menciones de distancia y categoría buscan texto en los títulos. No acreditan la distancia exacta ni el derecho de participación.
- [GeoNames ES.zip](https://download.geonames.org/export/zip/ES.zip), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Para regenerar el índice andaluz ejecuta `python3 scripts/places.py ES.zip`. Las coordenadas son aproximadas. Un municipio puede compartir coordenadas entre varios códigos. Las distancias son en línea recta. Las pruebas sin ubicación quedan fuera del filtro de radio.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) y [política de uso de teselas](https://operations.osmfoundation.org/policies/tiles/). Leaflet 1.9.4 y Leaflet.markercluster 1.5.3 con licencias en public/vendor.

## Ampliación

Añade un adaptador en scripts/ que entregue diccionarios como faa() y registra su iterable en collect(). Cada prueba necesita source, title, url HTTPS, fechas ISO start/end, town, province, sport, level y status. Las cadenas opcionales pueden quedar vacías. Si hay coordenadas fiables, aporta point como [lat, lng]. En otro caso se usa la mediana de coordenadas por localidad y provincia. La deduplicación es por URL. Antes de combinar catálogos solapados revisa derechos de uso y resuelve las coincidencias con URLs diferentes.
