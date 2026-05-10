#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(CodexFilesNative, NSObject)

RCT_EXTERN_METHOD(stageSharedFile:(NSString *)sourcePath
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(listWorkspaceFiles:(NSString *)workspaceID
                  dirPath:(NSString *)dirPath
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
