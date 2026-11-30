#!/bin/bash
# Builds the Mac widget extension (LoopStackWidget.appex) from widget/Shared.
# Output: widget/mac/build/Release/LoopStackWidget.appex, signed with your Apple
# Development identity through Xcode's automatic signing. Run from anywhere.
set -euo pipefail
cd "$(dirname "$0")"
GEM_HOME=/opt/homebrew/Cellar/cocoapods/1.16.2_2/libexec ruby generate.rb >/dev/null
xcodebuild -project LoopStackWidgetMac.xcodeproj -target LoopStackWidget -configuration Release \
  -allowProvisioningUpdates build 2>&1 | grep -E "error:|BUILD (SUCCEEDED|FAILED)" || true
test -d build/Release/LoopStackWidget.appex
echo "built $(pwd)/build/Release/LoopStackWidget.appex"
