fn main() {
    // Translations are compiled into the binary.
    println!("cargo:rerun-if-changed=locales");
    tauri_build::build();
}
