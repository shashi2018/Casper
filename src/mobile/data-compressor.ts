/**
 * Casper Mobile API Layer - Data Compressor
 * 
 * Data compression for mobile API responses to reduce bandwidth usage
 * and improve response times on mobile networks.
 * 
 * @module @casper/mobile/data-compressor
 */

import {
  CompressionConfig,
  CompressionAlgorithm,
  DEFAULT_COMPRESSION_CONFIG
} from './types';

/**
 * Compression result
 */
export interface CompressionResult {
  /** Compression succeeded */
  success: boolean;
  /** Compressed data */
  data?: Buffer;
  /** Original size in bytes */
  originalSize: number;
  /** Compressed size in bytes */
  compressedSize: number;
  /** Compression ratio */
  ratio: number;
  /** Algorithm used */
  algorithm: CompressionAlgorithm;
  /** Error message if failed */
  error?: string;
}

/**
 * Data Compressor - Mobile-optimized data compression
 * 
 * Provides efficient data compression for mobile API responses:
 * - Multiple compression algorithms (gzip, brotli, deflate)
 * - Adaptive compression based on payload size
 * - Compression ratio optimization
 * - Platform-specific compression settings
 */
export class DataCompressor {
  private config: CompressionConfig;

  constructor(config?: Partial<CompressionConfig>) {
    this.config = { ...DEFAULT_COMPRESSION_CONFIG, ...config };
  }

  /**
   * Compress data
   */
  async compress(data: string | Buffer): Promise<CompressionResult> {
    const originalData = typeof data === 'string' ? Buffer.from(data) : data;
    const originalSize = originalData.length;

    // Check if compression is enabled
    if (!this.config.enabled) {
      return {
        success: true,
        data: originalData,
        originalSize,
        compressedSize: originalSize,
        ratio: 1,
        algorithm: CompressionAlgorithm.NONE
      };
    }

    // Check minimum size threshold
    if (originalSize < this.config.minSizeBytes) {
      return {
        success: true,
        data: originalData,
        originalSize,
        compressedSize: originalSize,
        ratio: 1,
        algorithm: CompressionAlgorithm.NONE
      };
    }

    try {
      let compressed: Buffer;
      let algorithm = this.config.algorithm;

      switch (algorithm) {
        case CompressionAlgorithm.GZIP:
          compressed = await this.gzipCompress(originalData);
          break;
        case CompressionAlgorithm.BROTLI:
          compressed = await this.brotliCompress(originalData);
          break;
        case CompressionAlgorithm.DEFLATE:
          compressed = await this.deflateCompress(originalData);
          break;
        default:
          compressed = originalData;
          algorithm = CompressionAlgorithm.NONE;
      }

      const compressedSize = compressed.length;
      const ratio = compressedSize / originalSize;

      // Check if compression actually helped
      if (ratio > this.config.maxCompressionRatio && algorithm !== CompressionAlgorithm.NONE) {
        return {
          success: true,
          data: originalData,
          originalSize,
          compressedSize: originalSize,
          ratio: 1,
          algorithm: CompressionAlgorithm.NONE
        };
      }

      return {
        success: true,
        data: compressed,
        originalSize,
        compressedSize,
        ratio,
        algorithm
      };
    } catch (error) {
      return {
        success: false,
        originalSize,
        compressedSize: originalSize,
        ratio: 1,
        algorithm: CompressionAlgorithm.NONE,
        error: error instanceof Error ? error.message : 'Compression failed'
      };
    }
  }

  /**
   * Decompress data
   */
  async decompress(data: Buffer, algorithm: CompressionAlgorithm): Promise<Buffer> {
    if (algorithm === CompressionAlgorithm.NONE) {
      return data;
    }

    switch (algorithm) {
      case CompressionAlgorithm.GZIP:
        return this.gzipDecompress(data);
      case CompressionAlgorithm.BROTLI:
        return this.brotliDecompress(data);
      case CompressionAlgorithm.DEFLATE:
        return this.deflateDecompress(data);
      default:
        return data;
    }
  }

  /**
   * Get compression algorithm from content-encoding header
   */
  static algorithmFromHeader(header: string): CompressionAlgorithm {
    switch (header.toLowerCase()) {
      case 'gzip': return CompressionAlgorithm.GZIP;
      case 'br': return CompressionAlgorithm.BROTLI;
      case 'deflate': return CompressionAlgorithm.DEFLATE;
      case 'identity':
      default: return CompressionAlgorithm.NONE;
    }
  }

  /**
   * Get content-encoding header value from algorithm
   */
  static headerFromAlgorithm(algorithm: CompressionAlgorithm): string {
    switch (algorithm) {
      case CompressionAlgorithm.GZIP: return 'gzip';
      case CompressionAlgorithm.BROTLI: return 'br';
      case CompressionAlgorithm.DEFLATE: return 'deflate';
      default: return 'identity';
    }
  }

  /**
   * Gzip compress
   */
  private async gzipCompress(data: Buffer): Promise<Buffer> {
    // Use zlib for gzip compression
    const zlib = await import('zlib');
    return new Promise((resolve, reject) => {
      zlib.gzip(data, { level: this.config.level }, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }

  /**
   * Gzip decompress
   */
  private async gzipDecompress(data: Buffer): Promise<Buffer> {
    const zlib = await import('zlib');
    return new Promise((resolve, reject) => {
      zlib.gunzip(data, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }

  /**
   * Brotli compress
   */
  private async brotliCompress(data: Buffer): Promise<Buffer> {
    const zlib = await import('zlib');
    return new Promise((resolve, reject) => {
      zlib.brotliCompress(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: this.config.level } }, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }

  /**
   * Brotli decompress
   */
  private async brotliDecompress(data: Buffer): Promise<Buffer> {
    const zlib = await import('zlib');
    return new Promise((resolve, reject) => {
      zlib.brotliDecompress(data, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }

  /**
   * Deflate compress
   */
  private async deflateCompress(data: Buffer): Promise<Buffer> {
    const zlib = await import('zlib');
    return new Promise((resolve, reject) => {
      zlib.deflate(data, { level: this.config.level }, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }

  /**
   * Deflate decompress
   */
  private async deflateDecompress(data: Buffer): Promise<Buffer> {
    const zlib = await import('zlib');
    return new Promise((resolve, reject) => {
      zlib.inflate(data, (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<CompressionConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): CompressionConfig {
    return { ...this.config };
  }
}

/**
 * Create a new DataCompressor instance
 */
export function createDataCompressor(config?: Partial<CompressionConfig>): DataCompressor {
  return new DataCompressor(config);
}
