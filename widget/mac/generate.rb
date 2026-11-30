# Generates LoopStackWidgetMac.xcodeproj: one target, the widget extension, built from ../Shared.
# Run: GEM_HOME=/opt/homebrew/Cellar/cocoapods/1.16.2_2/libexec ruby generate.rb
require 'fileutils'
require 'xcodeproj'
here = File.expand_path(__dir__)
path = File.join(here, 'LoopStackWidgetMac.xcodeproj')
FileUtils.rm_rf(path)
proj = Xcodeproj::Project.new(path)
target = proj.new_target(:app_extension, 'LoopStackWidget', :osx, '14.0')
shared = proj.main_group.new_group('Shared', '../Shared')
Dir[File.join(here, '../Shared/*.swift')].sort.each do |f|
  ref = shared.new_file(File.basename(f))
  target.add_file_references([ref])
end
%w[WidgetKit SwiftUI AppIntents].each { |fw| target.add_system_framework(fw) }
proj.main_group.new_file('Info.plist')
proj.main_group.new_file('LoopStackWidget.entitlements')
target.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_NAME'] = 'LoopStackWidget'
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'app.loopstack.desktop.widget'
  s['INFOPLIST_FILE'] = 'Info.plist'
  s['CODE_SIGN_ENTITLEMENTS'] = 'LoopStackWidget.entitlements'
  s['DEVELOPMENT_TEAM'] = 'L48NRSTM9T'
  s['CODE_SIGN_STYLE'] = 'Automatic'
  s['SWIFT_VERSION'] = '5.0'
  s['MACOSX_DEPLOYMENT_TARGET'] = '14.0'
  s['MARKETING_VERSION'] = '0.1.0'
  s['CURRENT_PROJECT_VERSION'] = '1'
  s['SKIP_INSTALL'] = 'YES'
  s['ENABLE_HARDENED_RUNTIME'] = 'YES'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['LD_RUNPATH_SEARCH_PATHS'] = '$(inherited) @executable_path/../Frameworks @executable_path/../../../../Frameworks'
  s['SWIFT_EMIT_LOC_STRINGS'] = 'YES'
end
proj.save
puts "wrote #{path}"
