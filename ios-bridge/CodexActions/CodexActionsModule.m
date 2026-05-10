#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(CodexActionsNative, NSObject)

RCT_EXTERN_METHOD(list:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(run:(NSString *)actionID
                  inputs:(NSDictionary *)inputs
                  params:(NSDictionary *)params
                  workspaceID:(NSString *)workspaceID
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
