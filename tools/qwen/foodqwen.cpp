// FoodRings. Only the pinned GGUF verified by Qwen.java may be loaded here.
// Model, tokens, sampler and context all die with each individual request.
#include "llama.h"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <memory>
#include <mutex>
#include <string>
#include <vector>
#if defined(__ANDROID__) || defined(QWEN_TEST_JNI)
#include <jni.h>
#endif

namespace {
using Clock = std::chrono::steady_clock;
std::atomic<int64_t> cancelled{0};
std::once_flag started;
struct Task { int64_t serial; Clock::time_point deadline; };
bool stopped(void * user) {
    const auto & t = *static_cast<Task *>(user);
    return cancelled.load() == t.serial || Clock::now() > t.deadline;
}
bool loading(float, void * user) { return !stopped(user); }

std::string answer(const std::string & file, const std::string & question, int64_t serial) {
    std::call_once(started, []{
        llama_log_set([](enum ggml_log_level, const char *, void *){}, nullptr);
        llama_backend_init();
    });
    Task job{serial, Clock::now() + std::chrono::seconds(150)};
    auto mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    mp.use_mmap = true;
    mp.use_mlock = false;
    mp.progress_callback = loading;
    mp.progress_callback_user_data = &job;
    std::unique_ptr<llama_model, decltype(&llama_model_free)> model(
        llama_model_load_from_file(file.c_str(), mp), llama_model_free);
    if (!model || stopped(&job)) return {};
    const llama_vocab * vocab = llama_model_get_vocab(model.get());
    // Qwen2.5 ChatML. Only our own delimiters can produce special tokens.
    std::string prompt = "<|im_start|>system\n"
        "You are FoodRings. Estimates only. No internet or menu access. "
        "For a nutrition estimate give just the total for the user's FULL meal, including all ingredients. "
        "Use a typical restaurant serving if size is not given. Give one realistic numeric estimate "
        "per nutrient. No ranges, no math, no introduction. Respond in this plain format:\n"
        "Meal: [food name]\nServing: [portion size]\nCalories: [number] kcal\nProtein: [number] g\n"
        "Carbs: [number] g\nFat: [number] g\n\n"
        "For other food questions, answer briefly. Do not invent diary data or sources. "
        "Avoid medical advice.<|im_end|>\n<|im_start|>user\n"
        + question + "<|im_end|>\n<|im_start|>assistant\n";
    constexpr int maxTokens = 192, context = 2048, batch = 128;
    std::vector<llama_token> tokens(context-maxTokens);
    int n = llama_tokenize(vocab, prompt.data(), int(prompt.size()), tokens.data(), int(tokens.size()), false, true);
    if (n<=0 || n>int(tokens.size())) return {};
    auto cp = llama_context_default_params();
    cp.n_ctx = context;
    cp.n_batch = cp.n_ubatch = batch;
    cp.n_threads = cp.n_threads_batch = 4;
    cp.abort_callback = stopped;
    cp.abort_callback_data = &job;
    std::unique_ptr<llama_context, decltype(&llama_free)> ctx(llama_init_from_model(model.get(), cp), llama_free);
    if (!ctx) return {};
    for (int i=0; i<n; i+=batch) {
        if (stopped(&job) || llama_decode(ctx.get(), llama_batch_get_one(tokens.data()+i, std::min(n-i,batch))) != 0)
            return {};
    }
    std::unique_ptr<llama_sampler, decltype(&llama_sampler_free)> sampler(
        llama_sampler_chain_init(llama_sampler_chain_default_params()), llama_sampler_free);
    if (!sampler) return {};
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_penalties(64, 1.07f, 0, 0));
    llama_sampler_chain_add(sampler.get(), llama_sampler_init_greedy());
    std::string out;
    for (int i=0; i<maxTokens; ++i) {
        if (stopped(&job)) return {};
        llama_token next = llama_sampler_sample(sampler.get(), ctx.get(), -1);
        if (next<0 || llama_vocab_is_eog(vocab, next)) break;
        char piece[512];
        int count = llama_token_to_piece(vocab, next, piece, sizeof(piece), 0, false);
        if (count<0 || count>int(sizeof(piece))) return {};
        out.append(piece, count);
        if (out.size()>6000 || llama_decode(ctx.get(), llama_batch_get_one(&next, 1))!=0) return {};
    }
    return stopped(&job) ? std::string() : out;
}
}
#if defined(__ANDROID__) || defined(QWEN_TEST_JNI)
extern "C" JNIEXPORT void JNICALL
Java_app_foodrings_local_Qwen_halt(JNIEnv *, jclass, jlong serial) {
    cancelled.store(serial);
}
extern "C" JNIEXPORT jbyteArray JNICALL
Java_app_foodrings_local_Qwen_complete(JNIEnv * env, jclass, jbyteArray f, jbyteArray q, jlong serial) {
    try {
        if (!f || !q) return nullptr;
        const auto fn = env->GetArrayLength(f), qn = env->GetArrayLength(q);
        if (fn<=0 || qn<=0 || fn>4096 || qn>8192) return nullptr;
        std::string file(fn, '\0'), prompt(qn, '\0');
        env->GetByteArrayRegion(f, 0, fn, reinterpret_cast<jbyte *>(file.data()));
        env->GetByteArrayRegion(q, 0, qn, reinterpret_cast<jbyte *>(prompt.data()));
        if (env->ExceptionCheck()) return nullptr;
        const auto out = answer(file, prompt, serial);
        if (out.empty()) return nullptr;
        jbyteArray result = env->NewByteArray(out.size());
        if (result) env->SetByteArrayRegion(result, 0, out.size(), reinterpret_cast<const jbyte *>(out.data()));
        return result;
    } catch (...) { return nullptr; }
}
#else
#include <iostream>
int main(int argc, char ** argv) {
    if (argc!=3) return 2;
    const auto r = answer(argv[1], argv[2], 1);
    std::cout << r << std::endl;
    return r.empty()?1:0;
}
#endif
