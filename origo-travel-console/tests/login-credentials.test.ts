import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readLoginQueryCredentials,
  resolveLoginRedirect,
  safeRedirectPath,
  validateEmailCodeLogin,
  validateForgotPassword,
  validatePasswordLogin,
} from "../src/lib/login-credentials.ts";

describe("safeRedirectPath / resolveLoginRedirect", () => {
  it("accepts internal paths with query strings", () => {
    assert.equal(safeRedirectPath("/users?role=admin"), "/users?role=admin");
    assert.equal(resolveLoginRedirect("?next=/system-config"), "/system-config");
    assert.equal(resolveLoginRedirect("?redirect=/kb-audits"), "/kb-audits");
    assert.equal(resolveLoginRedirect("?next=/users&redirect=/roles"), "/users");
  });

  it("rejects external URLs, protocol-relative, backslash and auth/asset loops", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "/login",
      "/login?next=/users",
      "/login/confirm",
      "/_next/static/chunk.js",
      "",
      null,
      undefined,
    ]) {
      assert.equal(safeRedirectPath(bad), "/");
    }
  });
});

describe("readLoginQueryCredentials", () => {
  it("is inert unless explicitly enabled (dev only)", () => {
    assert.deepEqual(readLoginQueryCredentials("?username=admin&password=secret", false), {
      username: "",
      password: "",
      complete: false,
    });
  });

  it("trims username, preserves password whitespace and marks complete pairs", () => {
    const creds = readLoginQueryCredentials("?username=%20admin%20&password=a%20b%20", true);
    assert.deepEqual(creds, { username: "admin", password: "a b ", complete: true });
  });

  it("does not mark partial credentials as complete", () => {
    assert.deepEqual(readLoginQueryCredentials("?username=admin", true), {
      username: "admin",
      password: "",
      complete: false,
    });
    assert.equal(readLoginQueryCredentials("?username=&password=x", true).complete, false);
  });
});

describe("login & reset validators", () => {
  it("validatePasswordLogin returns ordered i18n keys", () => {
    assert.equal(validatePasswordLogin({ username: "  ", password: "x" }), "auth.validation.usernameRequired");
    assert.equal(validatePasswordLogin({ username: "admin", password: "" }), "auth.validation.passwordRequired");
    assert.equal(validatePasswordLogin({ username: "admin", password: "x" }), null);
  });

  it("validateEmailCodeLogin checks email format and 6-digit code", () => {
    assert.equal(validateEmailCodeLogin({ email: "", code: "123456" }), "auth.validation.emailRequired");
    assert.equal(validateEmailCodeLogin({ email: "bad", code: "123456" }), "auth.emailInvalid");
    assert.equal(validateEmailCodeLogin({ email: "a@b.com", code: "1234" }), "auth.validation.codeInvalid");
    assert.equal(validateEmailCodeLogin({ email: " A@B.com ", code: " 123456 " }), null);
  });

  it("validateForgotPassword enforces 8-72 password length", () => {
    assert.equal(
      validateForgotPassword({ email: "a@b.com", code: "123456", new_password: "short" }),
      "auth.validation.newPasswordInvalid",
    );
    assert.equal(
      validateForgotPassword({ email: "a@b.com", code: "123456", new_password: "long-enough-pass" }),
      null,
    );
  });
});
