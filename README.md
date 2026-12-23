# MapConfigurationAssistant

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.0.2.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running with Docker

Build and start the production container:

```bash
docker build -t map-configuration-assistant .
docker run --rm -p 8080:80 map-configuration-assistant
```

Then open `http://localhost:8080/`.

To edit the KomMonitor instance specific options without rebuilding the image, mount the JSON file
and assets into the container. `docker-compose.yml` mounts
`public/config/kommonitor-instance-config.json` and `public/assets`; start it with:

```bash
docker compose up --build
```

Edit files in `public/assets` on the host to replace or add images and icons.
The files are available immediately; reload the page to see changed images.
Image paths in the JSON should be relative to the web root, for
example `assets/metacom/cafe.png`.

For different host paths, use bind mounts:

```bash
docker run --rm -p 8080:80 \
  -v "/path/to/kommonitor-instance-config.json:/usr/share/nginx/html/config/kommonitor-instance-config.json:ro" \
  -v "/path/to/assets:/usr/share/nginx/html/assets:ro" \
  map-configuration-assistant
```

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## KomMonitor instance specific options

The selectable places in step 4 and indicators in step 6 are configured in
[`public/config/kommonitor-instance-config.json`](./public/config/kommonitor-instance-config.json). Place
groups define their `id`, display name, and icon. Place and indicator entries
define their ID, name, image path, and accessible image text. Indicators can
also include a description and additional metadata used when opening the map.
Image paths may be relative to the web root (for example,
`assets/metacom/cafe.png`) or absolute image URLs (for example, an `https://`
URL). Configured images are shown for matching indicators and georesources
in the simple selection.
The `mapStyles` array defines the available basemaps, including their preview
image, XYZ or WMS service settings, and external name.
The `initialMapView` object defines the latitude (`lat`), longitude (`lon`),
and zoom (`zoom`) used when no other place is selected and as the map preview's initial view.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
