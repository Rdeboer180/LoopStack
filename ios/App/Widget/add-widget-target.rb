# One-shot: adds the widget extension (LoopStackWidget, sources in ../../widget/Shared) and
# LoopStackWidgetPlugin.swift to App.xcodeproj, and embeds the extension in the app.
# Run once from ios/App:  GEM_HOME=/opt/homebrew/Cellar/cocoapods/1.16.2_2/libexec ruby Widget/add-widget-target.rb
require 'xcodeproj'
proj = Xcodeproj::Project.open('App.xcodeproj')
app = proj.targets.find { |t| t.name == 'App' } or abort 'no App target'
abort 'already added' if proj.targets.any? { |t| t.name == 'LoopStackWidget' }

# The native plugin joins the app's sources.
app_group = proj.main_group['App']
plugin = app_group.new_file('LoopStackWidgetPlugin.swift')
app.add_file_references([plugin])

# The extension.
ext = proj.new_target(:app_extension, 'LoopStackWidget', :ios, '17.0')
widget_group = proj.main_group.new_group('Widget', 'Widget')
widget_group.new_file('Info.plist')
widget_group.new_file('LoopStackWidget.entitlements')
shared = proj.main_group.new_group('WidgetShared', '../../widget/Shared')
Dir[File.join(__dir__, '../../../widget/Shared/*.swift')].sort.each do |f|
  ext.add_file_references([shared.new_file(File.basename(f))])
end
%w[WidgetKit SwiftUI AppIntents].each { |fw| ext.add_system_framework(fw) }
team = app.build_configurations.first.build_settings['DEVELOPMENT_TEAM']
ext.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_NAME'] = 'LoopStackWidget'
  s['PRODUCT_BUNDLE_IDENTIFIER'] = 'com.ryandeboer.loopstack.widget'
  s['INFOPLIST_FILE'] = 'Widget/Info.plist'
  s['CODE_SIGN_ENTITLEMENTS'] = 'Widget/LoopStackWidget.entitlements'
  s['DEVELOPMENT_TEAM'] = team
  s['CODE_SIGN_STYLE'] = 'Automatic'
  s['SWIFT_VERSION'] = '5.0'
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  s['TARGETED_DEVICE_FAMILY'] = '1,2'
  s['MARKETING_VERSION'] = app.build_configurations.first.build_settings['MARKETING_VERSION']
  s['CURRENT_PROJECT_VERSION'] = app.build_configurations.first.build_settings['CURRENT_PROJECT_VERSION']
  s['SKIP_INSTALL'] = 'YES'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['LD_RUNPATH_SEARCH_PATHS'] = '$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks'
  s['SWIFT_EMIT_LOC_STRINGS'] = 'YES'
end

# Embed in the app and build the extension first.
app.add_dependency(ext)
embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.dst_subfolder_spec = '13'
build_file = embed.add_file_reference(ext.product_reference, true)
build_file.settings = { 'ATTRIBUTES' => %w[RemoveHeadersOnCopy] }
proj.save
puts 'added LoopStackWidget'
