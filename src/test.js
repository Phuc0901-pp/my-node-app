import { Client } from "minio";

const minioClient = new Client({
  endPoint: "minio.raitek.cloud",
  port: 433,
  useSSL: true,
  accessKey: "mtryha11",
  secretKey: "Hpx21led",
});

const buckets = await minioClient.listBuckets();
console.log(buckets);
