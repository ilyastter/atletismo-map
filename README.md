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

El primer comando descarga el Excel del año en curso del [calendario FAA](https://atletismofaa.es/campeonatos). También descarga las próximas pruebas de Dorsalchip. Para reproducir la importación sin conexión usa `python3 scripts/build.py calendario.xlsx dorsalchip.json` con las dos respuestas originales. El lector está adaptado a la primera hoja y cabeceras actuales. Se excluyen filas sin provincia andaluza. La comprobación de volumen compara con la copia del repositorio. Revisa las localidades pendientes al renovar el calendario.

## Publicación

En GitHub Pages selecciona GitHub Actions como origen. El workflow consulta las fuentes y publica public/ los lunes a las 06:17 UTC y en ejecuciones manuales. Los cambios en main reutilizan el calendario de GitHub Pages salvo al migrar el formato de datos. El navegador aplica las fechas de apertura y cierre de Dorsalchip en horario peninsular incluso entre actualizaciones. Si solo hay fecha de cierre, incluye todo ese día. Una inscripción marcada como cerrada no se reabre por cálculo. Los cambios de plazo y de disponibilidad se conocerán en la próxima descarga. Si la actualización o pruebas fallan, la última publicación permanece disponible. El workflow no hace commits. Vigila los errores y la posible desactivación de tareas programadas por inactividad. Para otros alojamientos estáticos sirve solo public/ y programa la actualización por separado.

## Fuentes y precisión

- [FAA](https://atletismofaa.es/campeonatos) aporta fechas, provincia, localidad, instalación, modalidad, nivel y, en ocasiones, estado. Las menciones de distancia y categoría buscan texto en los títulos. No acreditan la distancia exacta ni el derecho de participación.
- [GeoNames ES.zip](https://download.geonames.org/export/zip/ES.zip), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Para regenerar el índice andaluz ejecuta `python3 scripts/places.py ES.zip`. Las coordenadas son aproximadas. Un municipio puede compartir coordenadas entre varios códigos. Las distancias son en línea recta. Las pruebas sin ubicación quedan fuera del filtro de radio.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) y [política de uso de teselas](https://operations.osmfoundation.org/policies/tiles/). Leaflet 1.9.4 y Leaflet.markercluster 1.5.3 con licencias en public/vendor.

## Importación y revisión

- [Dorsalchip](https://www.dorsalchip.es/proximoseventos.aspx) aporta próximas pruebas, enlaces y plazos. El adaptador consulta el listado JSON público paginado. Se excluyen actividades ajenas como renovaciones y entradas. No se consultan datos de participantes. La modalidad es orientativa. El acceso público no garantiza una licencia abierta ni la estabilidad de la API. Si una fuente falla o queda vacía no se publica la nueva instantánea.
- [IECA · SIMA](https://www.juntadeandalucia.es/institutodeestadisticaycartografia/sima/), coordenadas del núcleo principal. Se conserva un subconjunto local por código INE en public/sima.json. Para incorporar nuevos municipios ejecuta `python3 scripts/sima.py` tras actualizar el calendario y vuelve a generar los eventos. Las consultas a SIMA se realizan solo en este paso manual. GeoNames cubre los códigos postales y las localidades restantes. Los alias se definen por provincia en public/aliases.json.
- scripts/corrections.json mantiene recintos documentados por edición, fuentes y parejas verificadas entre el identificador de Dorsalchip y la ficha FAA. El punto representa el recinto, sin precisar la línea de salida. Sin localidad fiable se conserva la ficha fuera del mapa. No se asigna la capital por defecto.
- Se deduplica por URL y se combinan las parejas revisadas o las coincidencias inequívocas de nombre normalizado, día, provincia y localidad. En caso de discrepancia se conservan ambos enlaces y fechas. La fecha principal es la de FAA. El estado de inscripción de Dorsalchip prevalece cuando se conoce. Revisa los avisos de fechas y localidades pendientes del proceso de generación.
