import { defineConfig } from 'neostaged/config'

export default defineConfig({
  tasks: {
    '**/*.{ts,tsx}': ['eslint --cache --concurrency=auto'],
    '**/src-tauri/**/*.rs': [
      'cargo fmt --manifest-path src-tauri/Cargo.toml --all {nofiles}',
      'cargo clippy --manifest-path src-tauri/Cargo.toml --workspace --all-targets -- -D warnings {nofiles}'
    ]
  }
})
