// CodexTerminalModule.m
// Objective-C bridge declaration for the Swift module. Kept as a separate
// file so RN's macro magic finds the registration.

#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(CodexTerminalNative, NSObject)

RCT_EXTERN_METHOD(startSession:(NSString *)workspaceID
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(executeCommand:(NSString *)sessionID
                  line:(NSString *)line
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(pollEvents:(NSString *)sessionID
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(cancel:(NSString *)sessionID
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(closeSession:(NSString *)sessionID
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
