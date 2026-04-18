/**
 * Terraform Validation Tests
 * 
 * Tests for Terraform module configurations and infrastructure validation.
 * 
 * Coverage:
 * - KMS module validation
 * - Secret Manager module validation
 * - IAM bindings validation
 * - Resource naming conventions
 * - Compliance settings
 */

import * as fs from 'fs';
import * as path from 'path';

describe('Terraform Validation', () => {
  const terraformDir = path.resolve(__dirname, '../../terraform');

  describe('Module Structure', () => {
    it('should have KMS module directory', () => {
      const kmsModulePath = path.join(terraformDir, 'modules/kms');
      expect(fs.existsSync(kmsModulePath)).toBe(true);
    });

    it('should have Secrets module directory', () => {
      const secretsModulePath = path.join(terraformDir, 'modules/secrets');
      expect(fs.existsSync(secretsModulePath)).toBe(true);
    });

    it('should have IAM module directory', () => {
      const iamModulePath = path.join(terraformDir, 'modules/iam');
      expect(fs.existsSync(iamModulePath)).toBe(true);
    });
  });

  describe('KMS Module Configuration', () => {
    let kmsMainTf: string;

    beforeAll(() => {
      const kmsMainPath = path.join(terraformDir, 'modules/kms/main.tf');
      kmsMainTf = fs.readFileSync(kmsMainPath, 'utf-8');
    });

    it('should define key rings for all data classifications', () => {
      expect(kmsMainTf).toContain('user-data-keyring');
      expect(kmsMainTf).toContain('financial-data-keyring');
      expect(kmsMainTf).toContain('api-keys-keyring');
    });

    it('should configure automatic key rotation', () => {
      expect(kmsMainTf).toContain('rotation_period');
    });

    it('should define crypto keys for each key ring', () => {
      expect(kmsMainTf).toContain('user-pii-key');
      expect(kmsMainTf).toContain('payment-key');
      expect(kmsMainTf).toContain('api-credential-key');
    });

    it('should set proper key purpose', () => {
      expect(kmsMainTf).toContain('ENCRYPT_DECRYPT');
    });

    it('should use symmetric encryption', () => {
      expect(kmsMainTf).toContain('google_symmetric_encryption');
    });
  });

  describe('Secret Manager Module Configuration', () => {
    let secretsMainTf: string;

    beforeAll(() => {
      const secretsMainPath = path.join(terraformDir, 'modules/secrets/main.tf');
      secretsMainTf = fs.readFileSync(secretsMainPath, 'utf-8');
    });

    it('should define secrets with proper naming', () => {
      expect(secretsMainTf).toContain('secret_id');
    });

    it('should configure replication', () => {
      expect(secretsMainTf).toMatch(/replication/);
    });

    it('should support CMEK encryption', () => {
      expect(secretsMainTf).toMatch(/customer_managed_encryption/);
    });

    it('should define secret versions', () => {
      expect(secretsMainTf).toMatch(/google_secret_manager_secret_version/);
    });
  });

  describe('IAM Configuration', () => {
    let iamMainTf: string;

    beforeAll(() => {
      const iamMainPath = path.join(terraformDir, 'modules/iam/main.tf');
      iamMainTf = fs.readFileSync(iamMainPath, 'utf-8');
    });

    it('should define KMS access roles', () => {
      expect(iamMainTf).toContain('roles/cloudkms.cryptoKeyEncrypterDecrypter');
    });

    it('should define Secret Manager access roles', () => {
      expect(iamMainTf).toContain('roles/secretmanager.secretAccessor');
    });

    it('should follow least privilege principle', () => {
      // Should not grant owner or editor roles
      expect(iamMainTf).not.toContain('roles/owner');
      expect(iamMainTf).not.toContain('roles/editor');
    });

    it('should define service accounts', () => {
      expect(iamMainTf).toMatch(/google_service_account/);
    });
  });

  describe('Root Configuration', () => {
    let mainTf: string;
    let variablesTf: string;
    let outputsTf: string;

    beforeAll(() => {
      mainTf = fs.readFileSync(path.join(terraformDir, 'main.tf'), 'utf-8');
      variablesTf = fs.readFileSync(path.join(terraformDir, 'variables.tf'), 'utf-8');
      outputsTf = fs.readFileSync(path.join(terraformDir, 'outputs.tf'), 'utf-8');
    });

    it('should use modules for KMS', () => {
      expect(mainTf).toContain('module "kms"');
    });

    it('should use modules for secrets', () => {
      expect(mainTf).toContain('module "secrets"');
    });

    it('should define required variables', () => {
      expect(variablesTf).toContain('project_id');
      expect(variablesTf).toContain('environment');
      expect(variablesTf).toContain('region');
    });

    it('should output key resource IDs', () => {
      expect(outputsTf).toContain('key_ring_ids');
      expect(outputsTf).toContain('crypto_key_ids');
    });

    it('should output secret resource IDs', () => {
      expect(outputsTf).toContain('secret_ids');
    });
  });

  describe('Provider Configuration', () => {
    let providersTf: string;

    beforeAll(() => {
      providersTf = fs.readFileSync(path.join(terraformDir, 'providers.tf'), 'utf-8');
    });

    it('should configure Google provider', () => {
      expect(providersTf).toContain('google');
    });

    it('should set required provider version', () => {
      expect(providersTf).toContain('required_version');
    });
  });

  describe('File Structure', () => {
    it('should have README.md', () => {
      const readmePath = path.join(terraformDir, 'README.md');
      expect(fs.existsSync(readmePath)).toBe(true);
    });

    it('should have .gitignore', () => {
      const gitignorePath = path.join(terraformDir, '.gitignore');
      expect(fs.existsSync(gitignorePath)).toBe(true);
    });

    it('should have terraform.tfvars.example', () => {
      const tfvarsPath = path.join(terraformDir, 'terraform.tfvars.example');
      expect(fs.existsSync(tfvarsPath)).toBe(true);
    });
  });
});
