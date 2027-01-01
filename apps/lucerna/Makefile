# The builder verifies the Swift source archive through npm ci before this build.
.PHONY: build
build:
	swift build --package-path "$(PROJECT)" --cache-path "$(ISOLATION)/cache" \
	  --security-path "$(ISOLATION)/security" --config-path "$(ISOLATION)/config" \
	  --disable-automatic-resolution -c release
