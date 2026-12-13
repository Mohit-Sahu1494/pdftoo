import assert from "node:assert/strict";
import test from "node:test";
import { v2 as cloudinary } from "cloudinary";
import {
  deleteCloudinaryPdf,
  getPrivatePdfUrl,
  isCloudinaryConfigured,
  uploadPrivatePdf as uploadCloudinaryPdf,
} from "../src/lib/cloudinary";
import {
  deletePrivatePdf,
  getActiveStorageProvider,
  getSignedPdfUrl,
  uploadPrivatePdf,
} from "../src/lib/storage";

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => Promise<void> | void
) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    if (vars[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = vars[key];
    }
  }

  return Promise.resolve()
    .then(() => fn())
    .finally(() => {
      for (const key of Object.keys(vars)) {
        if (previous[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previous[key];
        }
      }
    });
}

test("storage provider selects cloudinary when credentials are set, otherwise local/r2", async () => {
  await withEnv(
    {
      CLOUDINARY_CLOUD_NAME: "demo-cloud",
      CLOUDINARY_API_KEY: "123456",
      CLOUDINARY_API_SECRET: "secret-key",
      R2_ACCOUNT_ID: undefined,
      R2_ACCESS_KEY_ID: undefined,
      R2_SECRET_ACCESS_KEY: undefined,
      R2_BUCKET_NAME: undefined,
    },
    async () => {
      assert.equal(isCloudinaryConfigured(), true);
      assert.equal(getActiveStorageProvider(), "cloudinary");

      const signed = await getSignedPdfUrl("uploads/sample.pdf", 300);
      const parsed = new URL(signed);
      assert.equal(parsed.hostname, "api.cloudinary.com");
      assert.equal(parsed.pathname, "/v1_1/demo-cloud/raw/download");
      assert.equal(parsed.searchParams.get("public_id"), "uploads/sample.pdf");
      assert.equal(parsed.searchParams.get("type"), "authenticated");
      assert.equal(parsed.searchParams.get("api_key"), "123456");
      assert.ok(parsed.searchParams.get("signature"));
      assert.ok(parsed.searchParams.get("expires_at"));
    }
  );

  await withEnv(
    {
      CLOUDINARY_CLOUD_NAME: "",
      CLOUDINARY_API_KEY: "",
      CLOUDINARY_API_SECRET: "",
      R2_ACCOUNT_ID: undefined,
      R2_ACCESS_KEY_ID: undefined,
      R2_SECRET_ACCESS_KEY: undefined,
      R2_BUCKET_NAME: undefined,
    },
    async () => {
      assert.equal(isCloudinaryConfigured(), false);
      assert.equal(getActiveStorageProvider(), "local");

      const signed = await getSignedPdfUrl(
        "uploads/sample.pdf",
        300,
        "http://localhost:3000"
      );
      const parsed = new URL(signed);
      assert.equal(parsed.pathname, "/api/agent/file");
      assert.equal(parsed.searchParams.get("key"), "uploads/sample.pdf");
    }
  );
});

test("cloudinary helper throws clear error when unconfigured", async () => {
  await withEnv(
    {
      CLOUDINARY_CLOUD_NAME: undefined,
      CLOUDINARY_API_KEY: undefined,
      CLOUDINARY_API_SECRET: undefined,
    },
    async () => {
      await assert.rejects(
        () => uploadCloudinaryPdf("uploads/a.pdf", Buffer.from("%PDF-1.4")),
        /not configured/i
      );
      assert.throws(() => getPrivatePdfUrl("uploads/a.pdf"), /not configured/i);
    }
  );
});

test("storage delegates upload and delete to cloudinary when configured", async () => {
  const originalUploadStream = cloudinary.uploader.upload_stream;
  const originalDestroy = cloudinary.uploader.destroy;

  let capturedUploadOpts: Record<string, unknown> | undefined;
  let capturedDestroyArgs: { publicId: string; opts: Record<string, unknown> } | undefined;

  (cloudinary.uploader as unknown as Record<string, unknown>).upload_stream = (
    opts: Record<string, unknown>,
    cb: (err: unknown, res: unknown) => void
  ) => {
    capturedUploadOpts = opts;
    return {
      end(buf: Buffer) {
        assert.ok(Buffer.isBuffer(buf));
        cb(null, { public_id: opts.public_id });
      },
    };
  };

  (cloudinary.uploader as unknown as Record<string, unknown>).destroy = async (
    publicId: string,
    opts: Record<string, unknown>
  ) => {
    capturedDestroyArgs = { publicId, opts };
    return { result: "ok" };
  };

  try {
    await withEnv(
      {
        CLOUDINARY_CLOUD_NAME: "demo-cloud",
        CLOUDINARY_API_KEY: "123456",
        CLOUDINARY_API_SECRET: "secret-key",
      },
      async () => {
        await uploadPrivatePdf("uploads/job-1.pdf", Buffer.from("%PDF-1.4 test"));
        assert.equal(capturedUploadOpts?.resource_type, "raw");
        assert.equal(capturedUploadOpts?.type, "authenticated");
        assert.equal(capturedUploadOpts?.public_id, "uploads/job-1.pdf");

        await deletePrivatePdf("uploads/job-1.pdf");
        assert.equal(capturedDestroyArgs?.publicId, "uploads/job-1.pdf");
        assert.equal(capturedDestroyArgs?.opts.resource_type, "raw");
        assert.equal(capturedDestroyArgs?.opts.type, "authenticated");
        assert.equal(capturedDestroyArgs?.opts.invalidate, true);
      }
    );
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
    cloudinary.uploader.destroy = originalDestroy;
  }
});

test("cloudinary helper surfaces HTTP 403 permission error clearly", async () => {
  const originalUploadStream = cloudinary.uploader.upload_stream;

  (cloudinary.uploader as unknown as Record<string, unknown>).upload_stream = (
    _opts: Record<string, unknown>,
    cb: (err: unknown, res: unknown) => void
  ) => {
    return {
      end() {
        cb(
          {
            message: "Server returned unexpected status code - 403",
            http_code: 403,
            name: "UnexpectedResponse",
          },
          undefined
        );
      },
    };
  };

  try {
    await withEnv(
      {
        CLOUDINARY_CLOUD_NAME: "demo-cloud",
        CLOUDINARY_API_KEY: "123456",
        CLOUDINARY_API_SECRET: "secret-key",
      },
      async () => {
        await assert.rejects(
          () => uploadCloudinaryPdf("uploads/fail.pdf", Buffer.from("%PDF-1.4")),
          /HTTP 403.*upload\/create permissions/i
        );
      }
    );
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
  }
});

test("deleteCloudinaryPdf ignores empty keys and not-found responses", async () => {
  const originalDestroy = cloudinary.uploader.destroy;
  (cloudinary.uploader as unknown as Record<string, unknown>).destroy = async () => ({
    result: "not found",
  });

  try {
    await withEnv(
      {
        CLOUDINARY_CLOUD_NAME: "demo-cloud",
        CLOUDINARY_API_KEY: "123456",
        CLOUDINARY_API_SECRET: "secret-key",
      },
      async () => {
        await deleteCloudinaryPdf("");
        await deleteCloudinaryPdf("uploads/missing.pdf");
      }
    );
  } finally {
    cloudinary.uploader.destroy = originalDestroy;
  }
});
