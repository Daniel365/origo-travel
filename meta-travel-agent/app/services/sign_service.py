"""
服务间请求签名（HMAC-SHA256，契约第 3 节）

    payload   = METHOD + "\\n" + path + "\\n" + timestamp + "\\n" + nonce + "\\n" + sha256hex(body)
    signature = hex(HMAC-SHA256(secret, payload))

必须与 Nest 侧 backendSigner.ts 逐字节一致：path 含 /api/v1 前缀，body 为原始请求体字节。
时间戳窗口 ±300s，签名用常量时间比对。
"""

import hashlib
import hmac
import secrets
import time
from dataclasses import dataclass
from enum import StrEnum
from typing import Optional


class SignFailure(StrEnum):
    """验签失败原因（只进日志，不对外）"""

    SECRET_MISSING = "secret_missing"
    HEADERS_MISSING = "headers_missing"
    TIMESTAMP_INVALID = "timestamp_invalid"
    TIMESTAMP_EXPIRED = "timestamp_expired"
    SIGNATURE_MISMATCH = "signature_mismatch"


@dataclass(frozen=True)
class SignedHeaders:
    """签名请求头的三个值"""

    timestamp: str
    nonce: str
    signature: str

    def to_headers(self) -> dict:
        return {
            "X-Timestamp": self.timestamp,
            "X-Nonce": self.nonce,
            "X-Signature": self.signature,
        }


class SignService:
    """签名的计算、签发与校验"""

    window_seconds = 300

    def compute(
        self, *, secret: str, method: str, path: str, timestamp: str, nonce: str, body: bytes
    ) -> str:
        body_sha256 = hashlib.sha256(body).hexdigest()
        payload = "\n".join([method.upper(), path, timestamp, nonce, body_sha256])
        return hmac.new(secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()

    def sign(
        self,
        *,
        secret: str,
        method: str,
        path: str,
        body: bytes = b"",
        timestamp: Optional[str] = None,
        nonce: Optional[str] = None,
    ) -> SignedHeaders:
        if timestamp is None:
            timestamp = str(int(time.time()))
        if nonce is None:
            nonce = secrets.token_hex(8)
        signature = self.compute(
            secret=secret, method=method, path=path, timestamp=timestamp, nonce=nonce, body=body
        )
        return SignedHeaders(timestamp=timestamp, nonce=nonce, signature=signature)

    def verify(
        self,
        *,
        secret: str,
        method: str,
        path: str,
        timestamp: Optional[str],
        nonce: Optional[str],
        signature: Optional[str],
        body: bytes,
        now: Optional[int] = None,
    ) -> Optional[SignFailure]:
        """通过返回 None，否则返回失败原因"""
        if not secret:
            return SignFailure.SECRET_MISSING
        if not timestamp or not nonce or not signature:
            return SignFailure.HEADERS_MISSING
        try:
            ts = int(timestamp)
        except ValueError:
            return SignFailure.TIMESTAMP_INVALID
        if now is None:
            now = int(time.time())
        if abs(now - ts) > self.window_seconds:
            return SignFailure.TIMESTAMP_EXPIRED
        expected = self.compute(
            secret=secret, method=method, path=path, timestamp=timestamp, nonce=nonce, body=body
        )
        if not hmac.compare_digest(expected, signature):
            return SignFailure.SIGNATURE_MISMATCH
        return None


sign_service = SignService()
