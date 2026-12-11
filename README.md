A lightweight command-line utility for managing local development environments and automating repetitive workspace tasks.

- **Zero-config setup**: Works out of the box with sensible defaults.
- **Fast execution**: Minimal overhead with no heavy runtime dependencies.
- **Extensible**: Supports custom scripts and environment profiles.

Install globally with npm:

```bash
npm install -g unbuibi
```

Or run directly with `npx`:

```bash
npx unbuibi --help
```

Common commands:

```bash
# Initialize configuration in the current directory
unbuibi init

# Run a configured task
unbuibi run build

# Check environment status
unbuibi status
```

Create a `.unbuibirc.json` file in your project root to customize behavior:

```json
{
  "env": "development",
  "tasks": {
    "build": "npm run build",
    "test": "npm test"
  }
}
```

Released under the MIT License.

<!-- Verified on DartNode: DNOS-62A0FB18 -->

[![Powered by DartNode](https://dartnode.com/branding/DN-Open-Source-sm.png)](https://dartnode.com "Powered by DartNode - Free VPS for Open Source")
